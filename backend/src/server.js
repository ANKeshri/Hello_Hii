import { fileURLToPath } from 'url';
import express from 'express';
import cookieParser from 'cookie-parser';
import path, { dirname } from 'path';
import os from 'os';
import authRoutes from './routes/auth.route.js';
import messageRoutes from './routes/message.route.js';
import { connectDB } from './lib/db.js';
import { ENV } from './lib/env.js';
import { IMAGE_TOO_LARGE_MESSAGE } from './lib/image.js';
import cors from 'cors';
import {app,server, closeSocketServer} from "./lib/socket.js";
import { closeRedis } from './lib/redis.js';
import mongoose from 'mongoose';



const __dirname = path.resolve(); 

const port = ENV.PORT || 3000;

// identifies which instance handled a request when several run behind nginx
const instanceId = ENV.INSTANCE_ID || os.hostname();
app.use((req, res, next) => {
  res.setHeader('X-Served-By', instanceId);
  next();
});

// liveness check for docker-compose (registered before the production catch-all route)
app.get('/health', (_, res) => {
  res.status(200).json({ status: 'ok', instance: instanceId });
});

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));
// allow frontend to send cookies to backend
app.use(cors({
  origin: ENV.CLIENT_URL,
  credentials: true,
}));
app.use(cookieParser());

// Middleware to parse JSON requests more cleaner syntax
app.use('/api/auth', authRoutes);
app.use('/api/messages' , messageRoutes);

app.use((err, req, res, next) => {
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ message: IMAGE_TOO_LARGE_MESSAGE });
  }
  next(err);
});

// make ready for deployment getting both frontend and backend in single server

if(ENV.NODE_ENV === 'production'){
  app.use(express.static(path.join(__dirname, '../frontend/dist')));


  app.get('*', (_, res) => {
    res.sendFile(path.join(__dirname, "../frontend","dist","index.html"));     
});
}

// Graceful shutdown. Docker sends SIGTERM on `docker stop` and waits 10s before SIGKILL.
// Clean up presence, disconnect sockets (clients reconnect to another instance through
// nginx), stop the HTTP server, then close Redis and MongoDB.
let isShuttingDown = false;
const shutdown = async (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`${signal} received, shutting down (instance: ${instanceId})`);
  // safety net: exit before Docker's SIGKILL even if something hangs
  setTimeout(() => process.exit(1), 8000).unref();
  try {
    await closeSocketServer();
    await closeRedis();
    await mongoose.connection.close();
  } catch (error) {
    console.error('Error during shutdown:', error);
  }
  process.exit(0);
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

server.listen(port, async () => {
  
  console.log(`Server running on port ${port} (instance: ${instanceId})`);
  connectDB();
});