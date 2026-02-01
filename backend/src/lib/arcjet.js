import arcjet, { shield, detectBot, tokenBucket,slidingWindow } from "@arcjet/node";
import {ENV} from "./env.js";

// Production mode - all security protections are LIVE
const isProduction = true;

const aj = arcjet({
  key: ENV.ARCJET_KEY,
  rules: [
    // Shield protects your app from common attacks e.g. SQL injection
    shield({ mode: "LIVE" }),
    // Create a bot detection rule
    detectBot({
      mode: "LIVE", // Live protection for production deployment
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
        mode: "LIVE", // Live rate limiting for production
        max: 100, // Max 100 requests
        interval: 60, // Per 60 seconds
    }),
  ],
});

export default aj;