// Online presence: which users have at least one open socket (tab/device).
//
// Two implementations behind one interface:
//   - memory: single instance (`npm run dev`, no REDIS_URL) - same behaviour as before
//   - redis:  shared by all instances; entries expire unless refreshed by heartbeats,
//             so users of a crashed instance go offline automatically
//
// Interface (all async):
//   addSocket(userId, socketId)    -> { cameOnline }   first socket of that user anywhere
//   removeSocket(userId, socketId) -> { wentOffline }  last socket of that user anywhere
//   getOnlineUserIds()             -> [userId]
//   start({ onOnlineUsersChanged }) / stop()           heartbeat loop (redis only)
//   removeAllLocalSockets()        -> number of users that went offline (graceful shutdown)

export const PRESENCE_TTL_MS = 30_000;
export const HEARTBEAT_INTERVAL_MS = 10_000;

// ---------------------------------------------------------------- memory

function createMemoryPresence() {
  const socketsByUser = new Map(); // userId -> Set<socketId>

  return {
    async addSocket(userId, socketId) {
      let sockets = socketsByUser.get(userId);
      const cameOnline = !sockets;
      if (!sockets) {
        sockets = new Set();
        socketsByUser.set(userId, sockets);
      }
      sockets.add(socketId);
      return { cameOnline };
    },

    async removeSocket(userId, socketId) {
      const sockets = socketsByUser.get(userId);
      if (!sockets) return { wentOffline: false };
      sockets.delete(socketId);
      if (sockets.size > 0) return { wentOffline: false };
      socketsByUser.delete(userId);
      return { wentOffline: true };
    },

    async getOnlineUserIds() {
      return [...socketsByUser.keys()];
    },

    start() {},
    stop() {},

    // single instance: everyone it knew about is gone with it, nobody left to notify
    async removeAllLocalSockets() {
      socketsByUser.clear();
      return 0;
    },
  };
}

// ---------------------------------------------------------------- redis
//
// Keys:
//   presence:user:<userId>  sorted set  member = socketId, score = expiresAt (ms)
//   presence:online         sorted set  member = userId,   score = expiresAt (ms)
//
// Redis can only expire whole keys, not individual set members, so the score holds each
// member's own expiry time. Anything with score <= now is treated as gone.
// Each instance refreshes the scores of *its own* sockets every HEARTBEAT_INTERVAL_MS.
// If an instance crashes, its entries stop being refreshed and expire after PRESENCE_TTL_MS;
// the sweep in the heartbeat removes expired users and broadcasts the new list.

const ONLINE_KEY = "presence:online";
const userKey = (userId) => `presence:user:${userId}`;

// Atomic: remove one socket, drop expired sockets, and if the user has no live socket left,
// remove them from the online set. Done in Lua so no other instance can interleave a
// connect between "count remaining sockets" and "mark offline" (which would wrongly mark
// a user offline while their new tab is open).
// KEYS[1] = presence:user:<userId>, KEYS[2] = presence:online
// ARGV[1] = socketId, ARGV[2] = userId, ARGV[3] = now (ms)
// returns 1 if the user went offline, else 0
const REMOVE_SOCKET_SCRIPT = `
redis.call('ZREM', KEYS[1], ARGV[1])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[3])
if redis.call('ZCARD', KEYS[1]) > 0 then
  return 0
end
redis.call('ZREM', KEYS[2], ARGV[2])
return 1
`;

function createRedisPresence(redis) {
  // sockets connected to THIS instance (socketId -> userId): the ones this instance refreshes
  const localSockets = new Map();
  let heartbeatTimer = null;
  let heartbeatRunning = false;

  const removeFromRedis = async (userId, socketId) => {
    const wentOffline = await redis.eval(REMOVE_SOCKET_SCRIPT, {
      keys: [userKey(userId), ONLINE_KEY],
      arguments: [socketId, userId, String(Date.now())],
    });
    return wentOffline === 1;
  };

  // refresh this instance's sockets, then sweep users whose entries expired
  const heartbeat = async (onOnlineUsersChanged) => {
    const now = Date.now();
    const expiresAt = now + PRESENCE_TTL_MS;
    let restoredUsers = 0;

    if (localSockets.size > 0) {
      // one round trip for all local sockets
      const pipeline = redis.multi();
      for (const [socketId, userId] of localSockets) {
        // plain ZADD (not "update only"): if Redis restarted and lost its data,
        // heartbeats rebuild the presence state within one interval
        pipeline.zAdd(userKey(userId), { score: expiresAt, value: socketId });
        pipeline.pExpire(userKey(userId), PRESENCE_TTL_MS);
        pipeline.zAdd(ONLINE_KEY, { score: expiresAt, value: userId }, { GT: true });
      }
      const replies = await pipeline.execAsPipeline();
      // every 3rd reply is the presence:online ZADD; 1 = the user had to be re-added
      restoredUsers = replies.filter((reply, index) => index % 3 === 2 && reply === 1).length;
    }

    // ZREMRANGEBYSCORE is atomic, so if several instances sweep at once only the one that
    // actually removed users gets a count > 0 and broadcasts
    const expiredUsers = await redis.zRemRangeByScore(ONLINE_KEY, "-inf", now);

    if (restoredUsers > 0 || expiredUsers > 0) await onOnlineUsersChanged();
  };

  return {
    async addSocket(userId, socketId) {
      localSockets.set(socketId, userId);
      const expiresAt = Date.now() + PRESENCE_TTL_MS;
      // MULTI: all three commands apply together
      const [, , addedToOnline] = await redis
        .multi()
        .zAdd(userKey(userId), { score: expiresAt, value: socketId })
        .pExpire(userKey(userId), PRESENCE_TTL_MS)
        // GT: only ever extend the user's expiry; returns 1 only if the user was not online
        .zAdd(ONLINE_KEY, { score: expiresAt, value: userId }, { GT: true })
        .exec();
      return { cameOnline: addedToOnline === 1 };
    },

    async removeSocket(userId, socketId) {
      localSockets.delete(socketId);
      return { wentOffline: await removeFromRedis(userId, socketId) };
    },

    async getOnlineUserIds() {
      return redis.zRangeByScore(ONLINE_KEY, Date.now(), "+inf");
    },

    start({ onOnlineUsersChanged }) {
      heartbeatTimer = setInterval(async () => {
        if (heartbeatRunning) return; // a slow Redis must not stack up overlapping heartbeats
        heartbeatRunning = true;
        try {
          await heartbeat(onOnlineUsersChanged);
        } catch (error) {
          // Redis down: entries simply aren't refreshed; the next successful beat repairs them
          console.error(`[presence] heartbeat failed: ${error.message}`);
        } finally {
          heartbeatRunning = false;
        }
      }, HEARTBEAT_INTERVAL_MS);
      heartbeatTimer.unref(); // never keeps the process alive on its own
    },

    stop() {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    },

    // graceful shutdown: remove this instance's sockets now instead of waiting for the TTL
    async removeAllLocalSockets() {
      const entries = [...localSockets];
      localSockets.clear();
      const results = await Promise.allSettled(
        entries.map(([socketId, userId]) => removeFromRedis(userId, socketId))
      );
      return results.filter((r) => r.status === "fulfilled" && r.value).length;
    },
  };
}

export const createPresence = ({ redis }) =>
  redis ? createRedisPresence(redis) : createMemoryPresence();
