import mongoose from "mongoose";


// every single message will have a sender, receiver, text, image(optional), timestamps
const messageSchema = new mongoose.Schema(
  {
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    receiverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    text: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    image: {
      type: String,
    },
  },
  { timestamps: true }
);

// Fetching a conversation page: each half of the $or (A->B and B->A) uses this index
// to read its messages already sorted newest-first, so MongoDB can merge both halves
// and stop after `limit` docs instead of scanning and sorting the whole collection.
messageSchema.index({ senderId: 1, receiverId: 1, _id: -1 });

const Message = mongoose.model("Message", messageSchema);

export default Message;