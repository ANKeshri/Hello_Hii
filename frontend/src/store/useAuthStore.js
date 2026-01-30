import { create } from "zustand";

export const useAuthStore = create((set) => ({
    authUser:{name:"Adi",_id:123,age:22},
    
    isLoggedIn:false,
    isLoading:false,

    login:()=>{
        console.log("Login called");
        set({isLoggedIn:true , isLoading:true});
    }
}));

