import express from 'express';

const router = express.Router();

// signup route

router.get('/signup', (req, res) => {
  res.send('Signup endpoint');
}
);

// login route

router.get('/login', (req, res) => {
  res.send('Login endpoint');
}
);

// logout route

router.get('/logout', (req, res) => {
  res.send('Logout endpoint');
}
);

export default router;