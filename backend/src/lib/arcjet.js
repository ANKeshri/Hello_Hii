import arcjet, { shield, detectBot, tokenBucket,slidingWindow } from "@arcjet/node";
import {ENV} from "./env.js";

// Use DRY_RUN in development to allow tools like Postman
const isDev = ENV.NODE_ENV !== "production";

const aj = arcjet({
  key: ENV.ARCJET_KEY,
  rules: [
    // Shield protects your app from common attacks e.g. SQL injection
    shield({ mode: isDev ? "DRY_RUN" : "LIVE" }),
    // Create a bot detection rule
    detectBot({
      mode: isDev ? "DRY_RUN" : "LIVE", // DRY_RUN in dev allows Postman
      // Block all bots except the following
      allow: [
        "CATEGORY:SEARCH_ENGINE", // Google, Bing, etc
        // Uncomment to allow these other common bot categories
        // See the full list at https://arcjet.com/bot-list
        //"CATEGORY:MONITOR", // Uptime monitoring services
        //"CATEGORY:PREVIEW", // Link previews e.g. Slack, Discord
      ],
    }),
    // Create a token bucket rate limit. Other algorithms are supported.
    slidingWindow({
        mode: isDev ? "DRY_RUN" : "LIVE", // DRY_RUN in dev for testing
        max: 100, // Max 100 requests
        interval: 60, // Per 60 seconds
    }),
  ],
});

export default aj;