import { Server } from "socket.io";
import http from "http";
import express from "express";
import { ENV } from "./env.js";
import { socketAuthMiddleware } from "../middleware/socket.auth.middleware.js";
import { createAdapter } from "@socket.io/redis-adapter";
import { isRedisEnabled, pubClient, subClient } from "./redis.js";
import { createPresence } from "./presence.js";

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: [ENV.CLIENT_URL],
    credentials: true,
  },
});

// With several instances, an emit must reach sockets connected to *other* instances.
// The Redis adapter publishes every broadcast (e.g. io.to("user:x").emit) to Redis;
// each instance is subscribed and delivers it to its own sockets in that room.
// Without REDIS_URL the default in-memory adapter is used (single instance, `npm run dev`).
if (isRedisEnabled) {
  io.adapter(createAdapter(pubClient, subClient));
  console.log("Socket.IO: Redis adapter enabled");
}

// apply authentication middleware to all socket connections
io.use(socketAuthMiddleware);

// every socket of a user (one per tab/device) joins this room,
// so emitting to the room reaches all of that user's open tabs
export const userRoom = (userId) => `user:${userId}`;

// A user is online while they have at least one open socket on ANY instance.
// With Redis: shared across instances, kept alive by heartbeats (see presence.js).
// Without Redis: in-memory, single instance.
const presence = createPresence({ redis: isRedisEnabled ? pubClient : null });
let isShuttingDown = false;

// io.emit() reaches every connected client; with the Redis adapter, on every instance
const broadcastOnlineUsers = async () => {
  try {
    io.emit("getOnlineUsers", await presence.getOnlineUserIds());
  } catch (error) {
    console.error(`[presence] could not broadcast online users: ${error.message}`);
  }
};

// heartbeat loop: refreshes this instance's sockets, expires users of crashed instances
presence.start({ onOnlineUsersChanged: broadcastOnlineUsers });

io.on("connection", async (socket) => {
  console.log("A user connected", socket.user.fullname);

  const userId = socket.userId;
  socket.join(userRoom(userId));

  // registered before any await so a very early disconnect is never missed
  socket.on("disconnect", async () => {
    console.log("A user disconnected", socket.user.fullname);
    if (isShuttingDown) return; // closeSocketServer() already removed this instance's sockets
    try {
      const { wentOffline } = await presence.removeSocket(userId, socket.id);
      // broadcast only when the user's LAST tab closed; other tabs keep them online
      if (wentOffline) await broadcastOnlineUsers();
    } catch (error) {
      // Redis down: the entry isn't refreshed anymore and expires after the TTL
      console.error(`[presence] remove failed for ${userId}: ${error.message}`);
    }
  });

  try {
    const { cameOnline } = await presence.addSocket(userId, socket.id);

    // the socket closed while we were registering it: undo, or it would stay "online"
    if (socket.disconnected) {
      const { wentOffline } = await presence.removeSocket(userId, socket.id);
      if (wentOffline) await broadcastOnlineUsers();
      return;
    }

    if (cameOnline) {
      // first tab of this user anywhere: everyone needs the new list
      await broadcastOnlineUsers();
    } else {
      // another tab of an already-online user: only this socket needs the list
      socket.emit("getOnlineUsers", await presence.getOnlineUserIds());
    }
  } catch (error) {
    // Redis down: the user can still chat; presence repairs itself on the next heartbeat
    console.error(`[presence] add failed for ${userId}: ${error.message}`);
  }
});

// Graceful shutdown (SIGTERM from `docker stop`, a deploy, or Ctrl+C):
// remove this instance's users from presence right away instead of after the TTL,
// then disconnect all sockets (clients reconnect through nginx to another instance)
// and stop the HTTP server.
export async function closeSocketServer() {
  isShuttingDown = true;
  presence.stop();
  try {
    const usersWentOffline = await presence.removeAllLocalSockets();
    if (usersWentOffline > 0) await broadcastOnlineUsers();
  } catch (error) {
    console.error(`[presence] cleanup on shutdown failed: ${error.message}`);
  }
  await new Promise((resolve) => io.close(() => resolve()));
}

export { io, app, server };