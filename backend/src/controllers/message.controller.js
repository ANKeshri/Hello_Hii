import cloudinary from "../lib/cloudinary.js";
import Message from "../models/Message.js";
import User from "../models/User.js";

export const getAllContacts = async (req, res) => {
    // Logic to get all contacts
    
    try{
        const loggedInUserId = req.user._id;
        const filteredUsers = await User.find({_id: {$ne: loggedInUserId}}).select("-password");
        res.status(200).json({users: filteredUsers});
    }

    catch(error){
        console.error("Error fetching contacts:", error);
        res.status(500).json({error: "Internal server error"});
    }
}

export const getMessagesByUserId = async (req, res) => {
    // Logic to get messages by user ID
    try{
        const myId = req.user._id;
        const {id:userToChatId} = req.params;

        const messages = await Message.find({
            $or: [
                {senderId: myId, receiverId: userToChatId},
                {senderId: userToChatId, receiverId: myId}
            ]
        }).sort({createdAt: 1}); // Sort by creation time ascending
        res.status(200).json({messages});
    }
    catch(error){
        console.error("Error fetching messages:", error);
        res.status(500).json({error: "Internal server error"});
    }
}

export const sendMessage = async (req, res) => {
    try{
        const {text, image} = req.body;
        const{id:receiverId} = req.params;
        const senderId = req.user._id;

        if(!text && !image){
            return  res.status(400).json({error: "Message text or image is required"});
        }
        if(senderId.equals(receiverId)){
            return res.status(400).json({error: "Cannot send message to yourself"});
        }
        const receiverExists = await User.findById(receiverId);
        if(!receiverExists){
            return res.status(404).json({error: "Receiver not found"});
        }

        let imageUrl;
        if(image){const uploadResponse = await cloudinary.uploader.upload(image);
        imageUrl = uploadResponse.secure_url;
        }
        const newMessage = new Message({
            senderId,
            receiverId,
            text,
            image: imageUrl
        });

        await newMessage.save();

        // todo: emit socket event here

        res.status(201).json({message: "Message sent successfully", newMessage});
    }
    catch(error){
        console.error("Error sending message:", error);
        res.status(500).json({error: "Internal server error"});
        
    }
}

export const getChatPartners = async (req, res) => {
    try{
        const loggedInUserId = req.user._id;
        const messages = await Message.find({
            $or: [
                {senderId: loggedInUserId},
                {receiverId: loggedInUserId}
            ]
        });

            const chatPartnerIds =[
                ...new Set(
                     messages.map(msg =>
                msg.senderId.toString() === loggedInUserId.toString()
                ? msg.receiverId.toString()
                : msg.senderId.toString()
            )
        ),
        ];
    
    const chatPartners = await User.find({_id: {$in: chatPartnerIds}}).select("-password"); // $in operator to fetch multiple users by their IDs
    res.status(200).json({chatPartners});
    }
    catch(error){
        console.error("Error fetching chat partners:", error);
        res.status(500).json({error: "Internal server error"});
    }
}