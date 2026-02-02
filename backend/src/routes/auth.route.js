import express from "express";
import { signup ,login , logout, updateProfile } from "../controllers/auth.controller.js";
import { protectRoute } from "../middleware/auth.middleware.js";
import { arcjetProtection } from "../middleware/arcjet.middleware.js";
const router = express.Router();

// Test route without Arcjet protection for debugging
router.get("/test", (req, res) => {
  res.status(200).json({ message: "Auth routes are working", timestamp: new Date().toISOString() });
});

// Check route without Arcjet protection since it's called on every page load
router.get("/check", protectRoute, (req, res) => {
  res.status(200).json(req.user);
});

// TEMPORARILY DISABLE ARCJET PROTECTION FOR DEBUGGING
// router.use(arcjetProtection); // applying arcjet protection to auth mutation routes only

router.post("/signup", signup);

router.post("/login", login);

router.post("/logout", logout); // it is post method because it changes server state by clearing cookie means logging out user

router.put("/update-profile",protectRoute, updateProfile);  // first we will  heck whether user is authenticated or not then allow to update profile
export default router;

