import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import authRoutes from './routes/auth.route.js';
import messageRoutes from './routes/message.route.js';

dotenv.config();

const app = express();

const __dirname = path.resolve(); 

const port = process.env.PORT || 3000;

// Middleware to parse JSON requests more cleaner syntax
app.use('/api/auth', authRoutes);
app.use('/api/messages' , messageRoutes);

// make ready for deployment getting both frontend and backend in single server

if(process.env.NODE_ENV === 'production'){
  app.use(express.static(path.join(__dirname, '../frontend/dist')));
  app.get('*', (_, res) => {
    res.sendFile(path.join(__dirname, '../frontend','dist','index.html'));     
});
}

app.listen(port, () => console.log(`Server running on port ${port}`));