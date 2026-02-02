import aj from "../lib/arcjet.js";
import {isSpoofedBot} from "@arcjet/inspect";
import {ENV} from "../lib/env.js";

export const arcjetProtection = async (req, res, next) => {
    // Skip Arcjet in development or if ARCJET_KEY is missing
    if (ENV.NODE_ENV === "development" || !ENV.ARCJET_KEY) {
        console.log("Skipping Arcjet protection - development mode or missing API key");
        return next();
    }
    
    try {
        const decision = await aj.protect(req);
        
        // Log decision for debugging
        console.log("Arcjet decision:", {
            denied: decision.isDenied,
            reason: decision.reason?.toString(),
            ip: decision.ip
        });

        if(decision.isDenied) {
            if(decision.reason.isRateLimit()){
                return res.status(429).json({ error: "Too many requests. Please try again later." });

            }
            else if(decision.reason.isBot()){
                console.log("Bot detected but allowing for auth endpoints");
                // For auth endpoints, be more lenient with bot detection
                if (req.path.includes('/auth/')) {
                    return next(); // Allow bots for authentication
                }
                return res.status(403).json({ error: "Access denied for bots." });

            }else{
                return res.status(403).json({ error: "Request denied by security policy " });

            }
        }
        //check for spoofed bots ie bots which acts like humans
        if(decision.results.some(isSpoofedBot)){
            console.log("Spoofed bot detected but allowing for auth endpoints");
            // Be more lenient for auth endpoints
            if (req.path.includes('/auth/')) {
                return next();
            }
            return res.status(403).json({
                error: "Access denied for spoofed bots.",
                message:"Malicious bot activity detected."
             });
        }

        next();
        
     } catch(error) {
        console.error("Arcjet protection error:", error);
        // Don't block requests on Arcjet errors - fail open
        console.log("Allowing request due to Arcjet error");
        next();
    }
}
        
