import express from 'express';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.route.js';
import messageRoutes from './routes/message.route.js';
const app = express();

// Middleware to parse JSON requests more cleaner syntax
app.use('/api/auth', authRoutes);
app.use('/api/messages' , messageRoutes);

dotenv.config();
const port = process.env.PORT || 3000;

app.listen(port, () => console.log(`Server running on port ${port}`));