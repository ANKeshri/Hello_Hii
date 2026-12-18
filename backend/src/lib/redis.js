import { createClient } from "redis";
import { ENV } from "./env.js";

// Redis is optional: set REDIS_URL to run several instances (docker-compose does).
// Without it (`npm run dev`), nothing here connects and the app runs single-instance as before.
export const isRedisEnabled = Boolean(ENV.REDIS_URL);

const RECONNECT_BASE_DELAY_MS = 100;
const RECONNECT_MAX_DELAY_MS = 5000;
const ERROR_LOG_INTERVAL_MS = 5000;

// Exponential backoff capped at 5s, retrying forever: a Redis outage degrades
// cross-instance features but must never take the server down.
const reconnectStrategy = (retries) =>
  Math.min(RECONNECT_BASE_DELAY_MS * 2 ** retries, RECONNECT_MAX_DELAY_MS);

// While Redis is down every reconnect attempt and failed publish reports an error;
// log at most one per client every few seconds instead of flooding the logs.
const createThrottledErrorLogger = (name) => {
  let lastLoggedAt = 0;
  return (error) => {
    const now = Date.now();
    if (now - lastLoggedAt < ERROR_LOG_INTERVAL_MS) return;
    lastLoggedAt = now;
    console.error(`[redis:${name}] ${error?.message || error}`);
  };
};

const attachLogging = (client, name, logError) => {
  // REQUIRED: a client emitting "error" with no listener would crash the Node process
  client.on("error", logError);
  client.on("ready", () => console.log(`[redis:${name}] connected`));
  client.on("end", () => console.log(`[redis:${name}] connection closed`));
};

let pubClient = null;
let subClient = null;

if (isRedisEnabled) {
  // Publisher: fail fast while disconnected (disableOfflineQueue). Otherwise every emit made
  // during an outage would pile up in memory and be flushed late, as a burst of stale events.
  pubClient = createClient({
    url: ENV.REDIS_URL,
    socket: { reconnectStrategy },
    disableOfflineQueue: true,
  });

  // Subscriber: a connection in subscribe mode can't run other commands, so it's separate.
  // It keeps the offline queue so its SUBSCRIBE waits for the first connection;
  // node-redis re-subscribes automatically after every reconnect.
  subClient = pubClient.duplicate({ disableOfflineQueue: false });

  const logPubError = createThrottledErrorLogger("pub");
  const logSubError = createThrottledErrorLogger("sub");
  attachLogging(pubClient, "pub", logPubError);
  attachLogging(subClient, "sub", logSubError);

  // The Socket.IO adapter calls pubClient.publish() without handling a rejected promise.
  // With the offline queue disabled, publishing during an outage rejects, and an unhandled
  // rejection crashes Node. Catch it here: the event is lost for other instances (it was
  // still delivered to sockets on this instance), and the message itself is safe in MongoDB.
  const publish = pubClient.publish.bind(pubClient);
  pubClient.publish = (...args) =>
    publish(...args).catch((error) => {
      logPubError(error);
      return 0; // PUBLISH normally returns the number of receivers
    });

  // Connect in the background: the HTTP server starts even if Redis isn't reachable yet.
  pubClient.connect().catch(logPubError);
  subClient.connect().catch(logSubError);
}

// graceful shutdown: QUIT lets Redis finish pending replies; failures don't matter on exit
export async function closeRedis() {
  if (!isRedisEnabled) return;
  await Promise.allSettled([pubClient.quit(), subClient.quit()]);
}

// pubClient doubles as the client for regular commands (presence). That's fine:
// only the subscriber connection is restricted to pub/sub commands.
export { pubClient, subClient };
