import { create } from "zustand";
import { axiosInstance } from "../lib/axios";
import toast from "react-hot-toast";
import { useAuthStore } from "./useAuthStore";

const MESSAGES_PAGE_SIZE = 30;
const MAX_SEND_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 500;

// crypto.randomUUID() needs a secure context (https or localhost); fall back otherwise
const generateClientMsgId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

// retry only when the request may not have reached the server or the server failed;
// 4xx errors (invalid input, too large) would fail the same way again
const isRetryableError = (error) => !error.response || error.response.status >= 500;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// a message can arrive twice (HTTP response + socket re-emit); keep one copy per _id
const appendIfNew = (messages, message) =>
  messages.some((m) => m._id === message._id) ? messages : [...messages, message];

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

      // messages are marked seen all at once up to a point in time, so unseen ones are
      // always the newest: if the latest page has none, there's nothing to mark
      const hasUnseenFromThem = res.data.messages.some((m) => m.senderId === userId && !m.seen);
      if (hasUnseenFromThem) get().markMessagesAsSeen(userId);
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

  // tell the server I've seen everything this user sent me; it notifies them via socket
  markMessagesAsSeen: async (userId) => {
    try {
      await axiosInstance.put(`/messages/seen/${userId}`);
    } catch (error) {
      // not worth a toast: the next chat open will retry
      console.log("Error marking messages as seen:", error);
    }
  },

  sendMessage: async (messageData) => {
    const { selectedUser } = get();
    // one id per message, reused by every retry, so the server stores it at most once
    const payload = { ...messageData, clientMsgId: generateClientMsgId() };

    for (let attempt = 1; attempt <= MAX_SEND_ATTEMPTS; attempt++) {
      try {
        const res = await axiosInstance.post(`/messages/send/${selectedUser._id}`, payload);
        // Just add the real message from server - no optimistic updates.
        // Functional update: append to the *current* list, not a copy taken before the await,
        // so socket messages that arrived during the request aren't overwritten.
        if (get().selectedUser?._id === selectedUser._id) {
          set((state) => ({ messages: appendIfNew(state.messages, res.data) }));
        }
        return;
      } catch (error) {
        if (attempt < MAX_SEND_ATTEMPTS && isRetryableError(error)) {
          await wait(RETRY_BASE_DELAY_MS * attempt);
          continue;
        }
        toast.error(error.response?.data?.message || "Something went wrong");
        return;
      }
    }
  },

  subscribeToMessages: () => {
    const { selectedUser, isSoundEnabled } = get();
    if (!selectedUser) return;

    const socket = useAuthStore.getState().socket;

    socket.on("newMessage", (newMessage) => {
      const isMessageSentFromSelectedUser = newMessage.senderId === selectedUser._id;
      if (!isMessageSentFromSelectedUser) return;

      // the server may re-emit a message when a retry hits an already-stored one
      if (get().messages.some((m) => m._id === newMessage._id)) return;
      set((state) => ({ messages: appendIfNew(state.messages, newMessage) }));

      // the chat is open, so the message is seen as it arrives
      get().markMessagesAsSeen(selectedUser._id);

      if (isSoundEnabled) {
        const notificationSound = new Audio("/sounds/notification.mp3");

        notificationSound.currentTime = 0; // reset to start
        notificationSound.play().catch((e) => console.log("Audio play failed:", e));
      }
    });

    // the other user opened this chat: my messages to them, up to seenUpTo, become ✓✓
    socket.on("messagesSeen", ({ seenBy, seenUpTo }) => {
      if (seenBy !== selectedUser._id) return;
      const cutoff = new Date(seenUpTo).getTime();

      set((state) => ({
        messages: state.messages.map((m) =>
          m.receiverId === seenBy && !m.seen && new Date(m.createdAt).getTime() <= cutoff
            ? { ...m, seen: true }
            : m
        ),
      }));
    });
  },

  unsubscribeFromMessages: () => {
    const socket = useAuthStore.getState().socket;
    socket.off("newMessage");
    socket.off("messagesSeen");
  },
}));