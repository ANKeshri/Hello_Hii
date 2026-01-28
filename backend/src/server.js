import { fileURLToPath } from 'url';
import express from 'express';
import dotenv from 'dotenv';
import path, { dirname } from 'path';
import authRoutes from './routes/auth.route.js';
import messageRoutes from './routes/message.route.js';
import { connectDB } from './lib/db.js';

dotenv.config();

const app = express();


const __dirname = path.resolve(); 

const port = process.env.PORT || 3000;

app.use(express.json());  // req.body

// Middleware to parse JSON requests more cleaner syntax
app.use('/api/auth', authRoutes);
app.use('/api/messages' , messageRoutes);

// make ready for deployment getting both frontend and backend in single server

if(process.env.NODE_ENV === 'production'){
  app.use(express.static(path.join(__dirname, '../frontend/dist')));


  app.get('*', (_, res) => {
    res.sendFile(path.join(__dirname, "../frontend","dist","index.html"));     
});
}

app.listen(port, async () => {
  
  console.log(`Server running on port ${port}`);
  connectDB();
});