import express from 'express';
import { getAllContacts } from '../controllers/message.controller.js';
import { protectRoute } from '../middleware/auth.middleware.js';
import { getMessagesByUserId, markMessagesAsSeen, sendMessage } from '../controllers/message.controller.js';
import { getChatPartners } from '../controllers/message.controller.js';
import { arcjetProtection } from '../middleware/arcjet.middleware.js';

const router = express.Router();
// TEMPORARILY DISABLE ARCJET PROTECTION FOR DEBUGGING  
// the middlewares execute in order - so request first goes to arcjetProtection then to protectRoute
// this way arcjet can block bad requests before auth check is done
// router.use(arcjetProtection,protectRoute);
router.use(protectRoute); // Only use auth protection, disable Arcjet

router.get("/contacts",getAllContacts);
router.get("/chats",getChatPartners);
router.get("/:id",getMessagesByUserId); // cant change order of routes bc :id will override /chats as it is dynamic
router.post('/send/:id',sendMessage);
router.put('/seen/:id', markMessagesAsSeen); // :id = the user whose messages I've now seen

export default router;