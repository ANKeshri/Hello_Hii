import mongoose from "mongoose";
import cloudinary from "../lib/cloudinary.js";
import { io, userRoom } from "../lib/socket.js";
import Message from "../models/Message.js";
import User from "../models/User.js";
import { getBase64SizeInBytes, IMAGE_TOO_LARGE_MESSAGE, isImageDataUri, MAX_IMAGE_SIZE_BYTES } from "../lib/image.js";

export const getAllContacts = async (req, res) => {
  try {
    const loggedInUserId = req.user._id;
    const filteredUsers = await User.find({ _id: { $ne: loggedInUserId } }).select("-password");

    res.status(200).json({ users: filteredUsers });
  } catch (error) {
    console.log("Error in getAllContacts:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const DEFAULT_PAGE_SIZE = 30;
const MAX_PAGE_SIZE = 50;

// GET /messages/:id?before=<messageId>&limit=30
// Returns one page of the conversation, oldest-first, plus whether older messages exist.
// The cursor is the _id of the oldest message the client already has.
export const getMessagesByUserId = async (req, res) => {
  try {
    const myId = req.user._id;
    const { id: userToChatId } = req.params;
    const { before } = req.query;

    if (!mongoose.isObjectIdOrHexString(userToChatId)) {
      return res.status(400).json({ message: "Invalid user id." });
    }
    if (before !== undefined && !mongoose.isObjectIdOrHexString(before)) {
      return res.status(400).json({ message: "Invalid cursor." });
    }

    const parsedLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isNaN(parsedLimit)
      ? DEFAULT_PAGE_SIZE
      : Math.min(Math.max(parsedLimit, 1), MAX_PAGE_SIZE);

    // _id is unique and increases over time, so "_id < cursor" never skips or repeats a message
    const cursor = before ? { _id: { $lt: new mongoose.Types.ObjectId(before) } } : {};

    // fetch one extra doc to know if there is another page, without a separate count query
    const page = await Message.find({
      $or: [
        { senderId: myId, receiverId: userToChatId, ...cursor },
        { senderId: userToChatId, receiverId: myId, ...cursor },
      ],
    })
      .sort({ _id: -1 })
      .limit(limit + 1);

    const hasMore = page.length > limit;
    const messages = page.slice(0, limit).reverse(); // newest-first -> oldest-first for display

    res.status(200).json({ messages, hasMore });
  } catch (error) {
    console.log("Error in getMessages controller: ", error.message);
    res.status(500).json({ error: "Internal server error" });
  }
};

// PUT /messages/seen/:id - the logged-in user has seen everything user :id sent them.
// One updateMany for the whole chat, then a single socket event to the sender.
export const markMessagesAsSeen = async (req, res) => {
  try {
    const myId = req.user._id;
    const { id: senderId } = req.params;

    if (!mongoose.isObjectIdOrHexString(senderId)) {
      return res.status(400).json({ message: "Invalid user id." });
    }

    // only messages created up to now; the sender's client uses the same cutoff,
    // so a message sent a moment later is never shown as seen by mistake
    const seenUpTo = new Date();
    const result = await Message.updateMany(
      {
        senderId,
        receiverId: myId,
        seen: { $ne: true }, // also matches older messages that have no `seen` field
        createdAt: { $lte: seenUpTo },
      },
      { $set: { seen: true } }
    );

    // skip the socket event when nothing changed (e.g. chat re-opened)
    if (result.modifiedCount > 0) {
      io.to(userRoom(senderId)).emit("messagesSeen", {
        seenBy: myId.toString(),
        seenUpTo: seenUpTo.toISOString(),
      });
    }

    res.status(200).json({ updated: result.modifiedCount });
  } catch (error) {
    console.log("Error in markMessagesAsSeen controller: ", error.message);
    res.status(500).json({ error: "Internal server error" });
  }
};

// a UUID from crypto.randomUUID(), or the client's fallback id: letters, digits, dashes
const CLIENT_MSG_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

// A retry of an already-stored message: return the stored copy instead of saving a duplicate.
// Re-emit it too, since we can't know whether the first attempt's emit happened;
// clients ignore a newMessage whose _id they already have (at-least-once delivery).
const respondWithExistingMessage = (res, message) => {
  io.to(userRoom(message.receiverId.toString())).emit("newMessage", message);
  return res.status(200).json(message);
};

export const sendMessage = async (req, res) => {
  const { clientMsgId } = req.body;
  try {
    const { text, image } = req.body;
    const { id: receiverId } = req.params;
    const senderId = req.user._id;

    if (!text && !image) {
      return res.status(400).json({ message: "Text or image is required." });
    }
    // optional, so clients that don't send it (older tabs, direct API calls) keep working
    if (
      clientMsgId !== undefined &&
      (typeof clientMsgId !== "string" || !CLIENT_MSG_ID_PATTERN.test(clientMsgId))
    ) {
      return res.status(400).json({ message: "Invalid clientMsgId." });
    }
    if (senderId.equals(receiverId)) {
      return res.status(400).json({ message: "Cannot send messages to yourself." });
    }
    const receiverExists = await User.exists({ _id: receiverId });
    if (!receiverExists) {
      return res.status(404).json({ message: "Receiver not found." });
    }

    // fast path for retries: checked before the image upload so a retry doesn't upload twice
    if (clientMsgId) {
      const existing = await Message.findOne({ senderId, clientMsgId });
      if (existing) return respondWithExistingMessage(res, existing);
    }

    let imageUrl;
    if (image) {
      if (!isImageDataUri(image)) {
        return res.status(400).json({ message: "Invalid image format." });
      }
      const imageSizeInBytes = getBase64SizeInBytes(image);
      if (imageSizeInBytes > MAX_IMAGE_SIZE_BYTES) {
        return res.status(413).json({ message: IMAGE_TOO_LARGE_MESSAGE });
      }

      // upload base64 image to cloudinary
      const uploadResponse = await cloudinary.uploader.upload(image);
      imageUrl = uploadResponse.secure_url;
    }

    const newMessage = new Message({
      senderId,
      receiverId,
      text,
      image: imageUrl,
      clientMsgId,
    });

    await newMessage.save();

    // reaches every open tab of the receiver; no-op if they're offline
    io.to(userRoom(receiverId)).emit("newMessage", newMessage);

    res.status(201).json(newMessage);
  } catch (error) {
    if (error?.http_code === 413) {
      return res.status(413).json({ message: IMAGE_TOO_LARGE_MESSAGE });
    }
    // two copies of the same message raced past the findOne above; the unique index let
    // exactly one save succeed (E11000 = duplicate key), so return that one
    if (error?.code === 11000 && clientMsgId) {
      try {
        const existing = await Message.findOne({ senderId: req.user._id, clientMsgId });
        if (existing) return respondWithExistingMessage(res, existing);
      } catch (lookupError) {
        console.log("Error looking up duplicate message: ", lookupError.message);
      }
    }
    console.log("Error in sendMessage controller: ", error.message);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getChatPartners = async (req, res) => {
  try {
    const loggedInUserId = req.user._id;

    // find all the messages where the logged-in user is either sender or receiver
    const messages = await Message.find({
      $or: [{ senderId: loggedInUserId }, { receiverId: loggedInUserId }],
    });

    const chatPartnerIds = [
      ...new Set(
        messages.map((msg) =>
          msg.senderId.toString() === loggedInUserId.toString()
            ? msg.receiverId.toString()
            : msg.senderId.toString()
        )
      ),
    ];

    const chatPartners = await User.find({ _id: { $in: chatPartnerIds } }).select("-password");

    res.status(200).json({ chatPartners });
  } catch (error) {
    console.error("Error in getChatPartners: ", error.message);
    res.status(500).json({ error: "Internal server error" });
  }
};