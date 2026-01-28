import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
 
  email: {
    type: String,
    required: true,
    unique: true 
},

 fullname: {
    type: String,
    required: true,
},

  password: {
    type: String,
    required: true,
    minlength: 6
},
profilePic:{
    type: String,
    default: ""
}
  
}, { timestamps: true }); // createdAt and updatedAt fields will be added automatically

const User = mongoose.model('User', userSchema); //tells us create a model named User using userSchema

export default User;