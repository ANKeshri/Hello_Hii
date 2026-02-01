import { fileURLToPath } from 'url';
import express from 'express';
import cookieParser from 'cookie-parser';
import path, { dirname } from 'path';
import authRoutes from './routes/auth.route.js';
import messageRoutes from './routes/message.route.js';
import { connectDB } from './lib/db.js';
import { ENV } from './lib/env.js';
import cors from 'cors';
import {app,server} from "./lib/socket.js";



const __dirname = path.resolve(); 

const port = ENV.PORT || 3000;

app.use(express.json({ limit: '50mb' }));  // req.body with larger limit for images
app.use(express.urlencoded({ extended: true, limit: '50mb' })); // for form data
// allow frontend to send cookies to backend
app.use(cors({
  origin: ENV.CLIENT_URL,
  credentials: true,
}));
app.use(cookieParser());

// Middleware to parse JSON requests more cleaner syntax
app.use('/api/auth', authRoutes);
app.use('/api/messages' , messageRoutes);

// make ready for deployment getting both frontend and backend in single server

if(ENV.NODE_ENV === 'production'){
  app.use(express.static(path.join(__dirname, '../frontend/dist')));


  app.get('*', (_, res) => {
    res.sendFile(path.join(__dirname, "../frontend","dist","index.html"));     
});
}

server.listen(port, async () => {
  
  console.log(`Server running on port ${port}`);
  connectDB();
});