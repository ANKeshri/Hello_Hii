import { useEffect, useLayoutEffect, useRef } from "react";
import { CheckCheckIcon, CheckIcon } from "lucide-react";
import { useAuthStore } from "../store/useAuthStore";
import { useChatStore } from "../store/useChatStore";
import ChatHeader from "./ChatHeader";
import NoChatHistoryPlaceholder from "./NoChatHistoryPlaceholder";
import MessageInput from "./MessageInput";
import MessagesLoadingSkeleton from "./MessagesLoadingSkeleton";

function ChatContainer() {
  const {
    selectedUser,
    getMessagesByUserId,
    messages,
    isMessagesLoading,
    subscribeToMessages,
    unsubscribeFromMessages,
    hasMoreMessages,
    isLoadingOlderMessages,
    loadOlderMessages,
  } = useChatStore();
  const { authUser } = useAuthStore();
  const messageEndRef = useRef(null);
  const scrollContainerRef = useRef(null);
  // scrollHeight just before an older page was requested, used to keep the view in place
  const heightBeforeLoadRef = useRef(null);
  // first/last message ids from the previous render, to tell "prepended older" from "appended new"
  const prevFirstIdRef = useRef(null);
  const prevLastIdRef = useRef(null);

  useEffect(() => {
    getMessagesByUserId(selectedUser._id);
    subscribeToMessages();

    // clean up
    return () => unsubscribeFromMessages();
  }, [selectedUser, getMessagesByUserId, subscribeToMessages, unsubscribeFromMessages]);

  // runs after the DOM updates but before paint, so scroll adjustments don't flicker
  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    const firstId = messages[0]?._id ?? null;
    const lastId = messages[messages.length - 1]?._id ?? null;
    const prevFirstId = prevFirstIdRef.current;
    const prevLastId = prevLastIdRef.current;

    const prependedOlder =
      container && prevFirstId && firstId !== prevFirstId && lastId === prevLastId;

    if (prependedOlder && heightBeforeLoadRef.current !== null) {
      // older messages were added above: push the scroll down by exactly their height
      container.scrollTop += container.scrollHeight - heightBeforeLoadRef.current;
      heightBeforeLoadRef.current = null;
    } else if (lastId && lastId !== prevLastId) {
      // first load of a chat jumps to the bottom; a new message scrolls smoothly
      messageEndRef.current?.scrollIntoView({ behavior: prevLastId ? "smooth" : "auto" });
    }

    prevFirstIdRef.current = firstId;
    prevLastIdRef.current = lastId;
  }, [messages]);

  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container || container.scrollTop > 80) return;
    if (!hasMoreMessages || isLoadingOlderMessages || isMessagesLoading) return;

    heightBeforeLoadRef.current = container.scrollHeight;
    loadOlderMessages();
  };

  return (
    <>
      <ChatHeader />
      {/* overflow-anchor:none - we restore the scroll position ourselves when older messages load */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 px-6 overflow-y-auto py-8 [overflow-anchor:none]"
      >
        {messages.length > 0 && !isMessagesLoading ? (
          <div className="max-w-3xl mx-auto space-y-6">
            {/* fixed height while older pages exist, so showing/hiding the text doesn't shift layout */}
            {hasMoreMessages && (
              <p
                className={`h-5 text-center text-xs text-slate-400 ${
                  isLoadingOlderMessages ? "" : "invisible"
                }`}
              >
                Loading older messages...
              </p>
            )}
            {messages.map((msg) => {
              const isMyMessage = String(msg.senderId) === String(authUser?._id);
              
              return (
                <div
                  key={msg._id}
                  className={`flex ${isMyMessage ? "justify-end" : "justify-start"} mb-4`}
                >
                  <div
                    className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
                      isMyMessage
                        ? "bg-cyan-600 text-white rounded-br-sm"
                        : "bg-slate-700 text-slate-200 rounded-bl-sm"
                    }`}
                  >
                    {msg.image && (
                      <img src={msg.image} alt="Shared" className="rounded-lg mb-2 max-w-full" />
                    )}
                    {msg.text && <p>{msg.text}</p>}
                    <p className="text-xs mt-1 opacity-75 flex items-center gap-1">
                      {new Date(msg.createdAt).toLocaleTimeString(undefined, {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      {/* ✓ sent, ✓✓ seen - only on my own messages */}
                      {isMyMessage &&
                        (msg.seen ? (
                          <CheckCheckIcon className="size-3.5 text-sky-200" aria-label="Seen" />
                        ) : (
                          <CheckIcon className="size-3.5" aria-label="Sent" />
                        ))}
                    </p>
                  </div>
                </div>
              );
            })}
            {/* 👇 scroll target */}
            <div ref={messageEndRef} />
          </div>
        ) : isMessagesLoading ? (
          <MessagesLoadingSkeleton />
        ) : (
          <NoChatHistoryPlaceholder name={selectedUser.fullname} />
        )}
      </div>

      <MessageInput />
    </>
  );
}

export default ChatContainer;
