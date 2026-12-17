import { Server } from "socket.io";
import http from "http";
import express from "express";
import { ENV } from "./env.js";
import { socketAuthMiddleware } from "../middleware/socket.auth.middleware.js";

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: [ENV.CLIENT_URL],
    credentials: true,
  },
});

// apply authentication middleware to all socket connections
io.use(socketAuthMiddleware);

// every socket of a user (one per tab/device) joins this room,
// so emitting to the room reaches all of that user's open tabs
export const userRoom = (userId) => `user:${userId}`;

// number of open sockets per user: { userId: count }
// a user is online while they have at least one open socket
const onlineSocketCounts = {};

io.on("connection", (socket) => {
  console.log("A user connected", socket.user.fullname);

  const userId = socket.userId;
  socket.join(userRoom(userId));
  onlineSocketCounts[userId] = (onlineSocketCounts[userId] || 0) + 1;

  // io.emit() is used to send events to all connected clients
  io.emit("getOnlineUsers", Object.keys(onlineSocketCounts));

  // with socket.on we listen for events from clients
  socket.on("disconnect", () => {
    console.log("A user disconnected", socket.user.fullname);
    onlineSocketCounts[userId] -= 1;
    if (onlineSocketCounts[userId] <= 0) delete onlineSocketCounts[userId];
    io.emit("getOnlineUsers", Object.keys(onlineSocketCounts));
  });
});

export { io, app, server };