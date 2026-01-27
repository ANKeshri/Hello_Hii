import express from 'express';

const router = express.Router();

// get all messages route
router.get('/send', (req, res) => {
  res.send('Get all messages endpoint');
});

export default router;