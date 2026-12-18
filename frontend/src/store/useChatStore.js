import { create } from "zustand";
import { axiosInstance } from "../lib/axios";
import toast from "react-hot-toast";
import { useAuthStore } from "./useAuthStore";

const MESSAGES_PAGE_SIZE = 30;

export const useChatStore = create((set, get) => ({
  allContacts: [],
  chats: [],
  messages: [],
  hasMoreMessages: false,
  isLoadingOlderMessages: false,
  activeTab: "chats",
  selectedUser: null,
  isUsersLoading: false,
  isMessagesLoading: false,
  isSoundEnabled: JSON.parse(localStorage.getItem("isSoundEnabled")) === true,

  toggleSound: () => {
    localStorage.setItem("isSoundEnabled", !get().isSoundEnabled);
    set({ isSoundEnabled: !get().isSoundEnabled });
  },

  setActiveTab: (tab) => set({ activeTab: tab }),
  setSelectedUser: (selectedUser) => set({ selectedUser }),

  getAllContacts: async () => {
    set({ isUsersLoading: true });
    try {
      const res = await axiosInstance.get("/messages/contacts");
      set({ allContacts: res.data.users });
    } catch (error) {
      toast.error(error.response.data.message);
    } finally {
      set({ isUsersLoading: false });
    }
  },
  getMyChatPartners: async () => {
    set({ isUsersLoading: true });
    try {
      const res = await axiosInstance.get("/messages/chats");
      set({ chats: res.data.chatPartners });
    } catch (error) {
      toast.error(error.response.data.message);
    } finally {
      set({ isUsersLoading: false });
    }
  },

  // opening a chat: load only the latest page
  getMessagesByUserId: async (userId) => {
    set({ isMessagesLoading: true, messages: [], hasMoreMessages: false });
    try {
      const res = await axiosInstance.get(`/messages/${userId}`, {
        params: { limit: MESSAGES_PAGE_SIZE },
      });
      // ignore the response if the user switched to another chat meanwhile
      if (get().selectedUser?._id !== userId) return;
      set({ messages: res.data.messages, hasMoreMessages: res.data.hasMore });
    } catch (error) {
      toast.error(error.response?.data?.message || "Something went wrong");
    } finally {
      if (get().selectedUser?._id === userId) set({ isMessagesLoading: false });
    }
  },

  // scrolling up: load the page of messages older than the oldest one we have
  loadOlderMessages: async () => {
    const { selectedUser, messages, hasMoreMessages, isLoadingOlderMessages, isMessagesLoading } =
      get();
    if (!selectedUser || !hasMoreMessages || isLoadingOlderMessages || isMessagesLoading) return;
    if (messages.length === 0) return;

    const userId = selectedUser._id;
    set({ isLoadingOlderMessages: true });
    try {
      const res = await axiosInstance.get(`/messages/${userId}`, {
        params: { before: messages[0]._id, limit: MESSAGES_PAGE_SIZE },
      });
      if (get().selectedUser?._id !== userId) return;
      // prepend; update the loading flag in the same render so the scroll fix-up measures one layout
      set((state) => ({
        messages: [...res.data.messages, ...state.messages],
        hasMoreMessages: res.data.hasMore,
        isLoadingOlderMessages: false,
      }));
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not load older messages");
    } finally {
      set({ isLoadingOlderMessages: false });
    }
  },

  sendMessage: async (messageData) => {
    const { selectedUser } = get();

    try {
      const res = await axiosInstance.post(`/messages/send/${selectedUser._id}`, messageData);
      // Just add the real message from server - no optimistic updates.
      // Functional update: append to the *current* list, not a copy taken before the await,
      // so socket messages that arrived during the request aren't overwritten.
      set((state) => ({ messages: [...state.messages, res.data] }));
    } catch (error) {
      toast.error(error.response?.data?.message || "Something went wrong");
    }
  },

  subscribeToMessages: () => {
    const { selectedUser, isSoundEnabled } = get();
    if (!selectedUser) return;

    const socket = useAuthStore.getState().socket;

    socket.on("newMessage", (newMessage) => {
      const isMessageSentFromSelectedUser = newMessage.senderId === selectedUser._id;
      if (!isMessageSentFromSelectedUser) return;

      const currentMessages = get().messages;
      set({ messages: [...currentMessages, newMessage] });

      if (isSoundEnabled) {
        const notificationSound = new Audio("/sounds/notification.mp3");

        notificationSound.currentTime = 0; // reset to start
        notificationSound.play().catch((e) => console.log("Audio play failed:", e));
      }
    });
  },

  unsubscribeFromMessages: () => {
    const socket = useAuthStore.getState().socket;
    socket.off("newMessage");
  },
}));