import arcjet, { shield, detectBot, tokenBucket,slidingWindow } from "@arcjet/node";
import {ENV} from "./env.js";

// Production mode - all security protections are LIVE
const isProduction = ENV.NODE_ENV === "production";

const aj = arcjet({
  key: ENV.ARCJET_KEY,
  rules: [
    // Shield protects app from common attacks e.g. SQL injection
    shield({ mode: isProduction ? "LIVE" : "DRY_RUN" }),
    // Create a bot detection rule - more permissive to avoid blocking legitimate users
    detectBot({
      mode: isProduction ? "LIVE" : "DRY_RUN",
      // Allow more bot categories to prevent false positives
      allow: [
        "CATEGORY:SEARCH_ENGINE", // Google, Bing, etc
        "CATEGORY:MONITOR", // Uptime monitoring services
        "CATEGORY:PREVIEW", // Link previews e.g. Slack, Discord
        "CATEGORY:API", // API clients
      ],
    }),
    // Create a token bucket rate limit with more generous limits
    slidingWindow({
        mode: isProduction ? "LIVE" : "DRY_RUN",
        max: 500, // Increased limit - Max 500 requests
        interval: 60, // Per 60 seconds
    }),
  ],
});

export default aj;