import jwt from "jsonwebtoken";
import { ENV } from "../lib/env.js";
import User from "../models/User.js";

export const socketAuthMiddleware = async (socket, next) => { // socket connection from frontend
    try {
        //extract token from httpOnly cookie
        const token = socket.handshake.headers.cookie
            ?.split("; ")
            .find((row) => row.startsWith("jwt="))
            ?.split("=")[1];

        if (!token) {
            return next(new Error("Not authorized, no token"));
        }

        //verify the token
        const decoded = jwt.verify(token, ENV.JWT_SECRET);
        if (!decoded) {
            console.log("socket conection failed: invalid token");
            return next(new Error("Not authorized, token failed"));

        }
        //fetch the user from database
        const user = await User.findById(decoded.userId).select("-password");
        if (!user) {
            console.log("socket connection failed: user not found");
            return next(new Error("Not authorized, user not found"));
        }
        //attach user to socket object instead of reqquest
        socket.user = user;
        socket.userId = user._id.toString();
        console.log(`Socket connected: ${socket.user.fullname} (${socket.userId})`);
        next();
    } catch (error) {
        console.log("Error in socket authentication middleware:", error.message);
        next(new Error("Internal server error"));
    }
};

