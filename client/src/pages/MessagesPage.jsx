import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCheck,
  FileText,
  MessageCirclePlus,
  Phone,
  Search,
  Send,
  Smile,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Avatar from "../components/common/Avatar";
import Button from "../components/common/Button";
import Modal from "../components/common/Modal";
import UploadMedia from "../components/common/UploadMedia";
import EmptyState from "../components/common/EmptyState";
import LoadingSkeleton from "../components/common/LoadingSkeleton";
import { api, apiMessage } from "../services/api";
import { getSocket } from "../services/socket";
import { useAuth } from "../store/AuthContext";
import { useToast } from "../store/ToastContext";
import { useCall } from "../store/CallContext";
import { useDebounce } from "../hooks/useDebounce";
import { absoluteMediaUrl, relativeTime } from "../utils/format";

const emojis = ["😀", "😂", "🥰", "👍", "💜", "🎉", "👏", "🙏"];

export default function MessagesPage() {
  const { conversationId } = useParams();
  const { user } = useAuth();
  const { show } = useToast();
  const { startCall } = useCall();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const bottomRef = useRef(null);
  const typingTimer = useRef(null);
  const [content, setContent] = useState("");
  const [media, setMedia] = useState([]);
  const [replyTo, setReplyTo] = useState(null);
  const [typingUser, setTypingUser] = useState(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [groupMode, setGroupMode] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [messageSearch, setMessageSearch] = useState("");
  const [conversationSearch, setConversationSearch] = useState("");
  const debouncedUserSearch = useDebounce(userSearch);
  const debouncedMessageSearch = useDebounce(messageSearch);

  const conversations = useQuery({
    queryKey: ["conversations"],
    queryFn: () => api.get("/messages/conversations").then((response) => response.data.data),
  });
  const messages = useQuery({
    queryKey: ["messages", conversationId, debouncedMessageSearch],
    queryFn: () =>
      api
        .get(`/messages/conversations/${conversationId}/messages`, {
          params: { limit: 50, q: debouncedMessageSearch || undefined },
        })
        .then((response) => response.data.data),
    enabled: Boolean(conversationId),
  });
  const userResults = useQuery({
    queryKey: ["message-user-search", debouncedUserSearch],
    queryFn: () => api.get("/users/search", { params: { q: debouncedUserSearch } }).then((response) => response.data.data),
    enabled: newChatOpen && debouncedUserSearch.length >= 2,
  });

  const active = conversations.data?.find((item) => item.id === conversationId);
  const displayConversation = (conversation) => {
    if (conversation.type === "GROUP") {
      return { fullName: conversation.name || "Nhóm chat", profile: { avatarUrl: conversation.avatarUrl }, isOnline: false };
    }
    return conversation.members.find((member) => member.userId !== user.id)?.user || user;
  };

  useEffect(() => {
    if (!conversationId && conversations.data?.length) navigate(`/messages/${conversations.data[0].id}`, { replace: true });
  }, [conversationId, conversations.data, navigate]);

  useEffect(() => {
    if (!conversationId) return;
    const socket = getSocket();
    socket.emit("conversation:join", conversationId);
    socket.emit("message:read", { conversationId });
    api.post(`/messages/conversations/${conversationId}/read`).catch(() => {});
    const onNew = (message) => {
      if (message.conversationId === conversationId) {
        queryClient.setQueryData(["messages", conversationId, debouncedMessageSearch], (current = []) =>
          current.some((item) => item.id === message.id) ? current : [message, ...current],
        );
        socket.emit("message:read", { conversationId });
      }
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
    };
    const onTyping = (payload) => {
      if (payload.conversationId === conversationId && payload.user.id !== user.id) setTypingUser(payload.isTyping ? payload.user : null);
    };
    const onRevoked = ({ messageId }) => {
      queryClient.setQueryData(["messages", conversationId, debouncedMessageSearch], (current = []) =>
        current.map((item) => item.id === messageId ? { ...item, content: null, mediaUrl: null, status: "REVOKED", deletedAt: new Date().toISOString() } : item),
      );
    };
    socket.on("message:new", onNew);
    socket.on("typing:update", onTyping);
    socket.on("message:revoked", onRevoked);
    return () => {
      socket.off("message:new", onNew);
      socket.off("typing:update", onTyping);
      socket.off("message:revoked", onRevoked);
    };
  }, [conversationId, debouncedMessageSearch, queryClient, user.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.data?.length, typingUser]);

  const send = async (event) => {
    event.preventDefault();
    if ((!content.trim() && !media.length) || !conversationId) return;
    const socket = getSocket();
    const originalContent = content;
    const originalMedia = media;
    const originalReplyTo = replyTo;
    const payload = {
      content: content.trim() || null,
      mediaUrl: media[0]?.url,
      mediaType: media[0]?.type,
      replyToId: replyTo?.id,
    };
    const tempId = `temp-${Date.now()}`;
    queryClient.setQueryData(["messages", conversationId, debouncedMessageSearch], (current = []) => [
      {
        id: tempId,
        ...payload,
        conversationId,
        senderId: user.id,
        sender: user,
        status: "SENT",
        createdAt: new Date().toISOString(),
        replyTo,
        reads: [],
      },
      ...current,
    ]);
    setContent("");
    setMedia([]);
    setReplyTo(null);
    socket.emit("typing:stop", { conversationId });
    try {
      const response = await api.post(
        `/messages/conversations/${conversationId}/messages`,
        payload,
      );
      const savedMessage = response.data.data;
      queryClient.setQueryData(
        ["messages", conversationId, debouncedMessageSearch],
        (current = []) => {
          const withoutTemporary = current.filter((item) => item.id !== tempId);
          return withoutTemporary.some((item) => item.id === savedMessage.id)
            ? withoutTemporary
            : [savedMessage, ...withoutTemporary];
        },
      );
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
    } catch (error) {
      queryClient.setQueryData(
        ["messages", conversationId, debouncedMessageSearch],
        (current = []) => current.filter((item) => item.id !== tempId),
      );
      setContent(originalContent);
      setMedia(originalMedia);
      setReplyTo(originalReplyTo);
      show(apiMessage(error, "Không thể gửi tin nhắn"), "error");
    }
  };

  const handleTyping = (value) => {
    setContent(value);
    const socket = getSocket();
    socket.emit("typing:start", { conversationId });
    window.clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => socket.emit("typing:stop", { conversationId }), 900);
  };

  const startDirect = async (targetId) => {
    try {
      const response = await api.post("/messages/conversations/direct", { userId: targetId });
      setNewChatOpen(false);
      setUserSearch("");
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
      navigate(`/messages/${response.data.data.id}`);
    } catch (error) {
      show(apiMessage(error), "error");
    }
  };
  const createGroup = async () => {
    try {
      const response = await api.post("/messages/conversations/group", {
        name: groupName,
        memberIds: selectedUsers.map((item) => item.id),
      });
      setNewChatOpen(false);
      setSelectedUsers([]);
      setGroupName("");
      setGroupMode(false);
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
      navigate(`/messages/${response.data.data.id}`);
    } catch (error) {
      show(apiMessage(error), "error");
    }
  };
  const revokeMutation = useMutation({
    mutationFn: (id) => api.delete(`/messages/messages/${id}`),
    onError: (error) => show(apiMessage(error), "error"),
  });
  const renderedMessages = useMemo(() => [...(messages.data || [])].reverse(), [messages.data]);
  const filteredConversations = useMemo(
    () =>
      (conversations.data || []).filter((conversation) =>
        displayConversation(conversation).fullName
          .toLowerCase()
          .includes(conversationSearch.trim().toLowerCase()),
      ),
    [conversations.data, conversationSearch],
  );

  return (
    <div className="surface mx-auto flex h-[calc(100vh-6.8rem)] max-w-6xl overflow-hidden lg:h-[calc(100vh-6rem)]">
      <aside className={`${conversationId ? "hidden md:flex" : "flex"} w-full shrink-0 flex-col border-r border-slate-100 dark:border-white/10 md:w-80`}>
        <div className="flex items-center gap-2 border-b border-slate-100 p-4 dark:border-white/10"><h1 className="flex-1 text-xl font-black">Tin nhắn</h1><button onClick={() => setNewChatOpen(true)} className="rounded-xl bg-brand-50 p-2.5 text-brand-600 hover:bg-brand-100 dark:bg-brand-500/15" aria-label="Cuộc trò chuyện mới"><MessageCirclePlus className="h-5 w-5" /></button></div>
        <div className="relative m-3"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={conversationSearch} onChange={(event) => setConversationSearch(event.target.value)} className="field py-2 pl-9" placeholder="Tìm cuộc trò chuyện..." /></div>
        <div className="flex-1 overflow-y-auto">
          {conversations.isLoading && <div className="p-3"><LoadingSkeleton count={2} /></div>}
          {filteredConversations.map((conversation) => {
            const display = displayConversation(conversation);
            const lastMessage = conversation.messages[0];
            return (
              <button key={conversation.id} onClick={() => navigate(`/messages/${conversation.id}`)} className={`flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-white/5 ${conversation.id === conversationId ? "bg-brand-50 dark:bg-brand-500/10" : ""}`}>
                <Avatar user={display} showStatus={conversation.type === "DIRECT"} />
                <div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-bold">{display.fullName}</p>{lastMessage && <span className="shrink-0 text-[10px] text-slate-400">{relativeTime(lastMessage.createdAt)}</span>}</div><p className={`truncate text-xs ${conversation.unreadCount ? "font-bold text-slate-800 dark:text-white" : "text-slate-500"}`}>{lastMessage?.senderId === user.id ? "Bạn: " : ""}{lastMessage?.content || (lastMessage?.mediaUrl ? "Đã gửi một tệp" : "Bắt đầu trò chuyện")}</p></div>
                {conversation.unreadCount > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">{conversation.unreadCount}</span>}
              </button>
            );
          })}
          {conversations.data?.length === 0 && <EmptyState title="Chưa có cuộc trò chuyện" description="Bắt đầu nhắn tin với một người bạn." />}
        </div>
      </aside>

      <section className={`${conversationId ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col`}>
        {active ? (
          <>
            <header className="flex h-16 items-center gap-3 border-b border-slate-100 px-4 dark:border-white/10">
              <button onClick={() => navigate("/messages")} className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-white/10 md:hidden" aria-label="Quay lại"><ArrowLeft className="h-5 w-5" /></button>
              <Avatar user={displayConversation(active)} size="sm" showStatus={active.type === "DIRECT"} />
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{displayConversation(active).fullName}</p><p className="text-[11px] text-slate-500">{active.type === "GROUP" ? `${active.members.length} thành viên` : displayConversation(active).isOnline ? "Đang hoạt động" : `Hoạt động ${relativeTime(displayConversation(active).lastActiveAt)}`}</p></div>
              {active.type === "DIRECT" && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={() =>
                      startCall({
                        conversationId: active.id,
                        peer: displayConversation(active),
                        mode: "AUDIO",
                      })
                    }
                    className="rounded-xl p-2.5 text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-500/10"
                    aria-label="Gọi thoại"
                    title="Gọi thoại"
                  >
                    <Phone className="h-5 w-5" />
                  </button>
                  <button
                    onClick={() =>
                      startCall({
                        conversationId: active.id,
                        peer: displayConversation(active),
                        mode: "VIDEO",
                      })
                    }
                    className="rounded-xl p-2.5 text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-500/10"
                    aria-label="Gọi video"
                    title="Gọi video"
                  >
                    <Video className="h-5 w-5" />
                  </button>
                </div>
              )}
              <div className="relative hidden sm:block"><Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" /><input value={messageSearch} onChange={(event) => setMessageSearch(event.target.value)} className="field w-44 py-2 pl-8 text-xs" placeholder="Tìm tin nhắn" /></div>
            </header>
            <div className="flex-1 overflow-y-auto bg-slate-50/50 p-4 dark:bg-black/10">
              {messages.isLoading && <LoadingSkeleton count={2} />}
              <div className="space-y-2">
                {renderedMessages.map((message) => {
                  const own = message.senderId === user.id;
                  const revoked = message.status === "REVOKED" || message.deletedAt;
                  return (
                    <div key={message.id} className={`group flex items-end gap-2 ${own ? "justify-end" : "justify-start"}`}>
                      {!own && <Avatar user={message.sender} size="xs" />}
                      <div className={`max-w-[78%] ${own ? "items-end" : "items-start"} flex flex-col`}>
                        {active.type === "GROUP" && !own && <span className="mb-1 px-2 text-[10px] text-slate-500">{message.sender.fullName}</span>}
                        {message.replyTo && <div className="mb-1 max-w-full truncate rounded-lg border-l-2 border-brand-400 bg-slate-200/60 px-3 py-1.5 text-[11px] text-slate-500 dark:bg-white/10">{message.replyTo.content || "Tệp đính kèm"}</div>}
                        <button disabled={revoked} onClick={() => !revoked && setReplyTo(message)} className={`rounded-2xl px-3.5 py-2.5 text-left text-sm shadow-sm ${revoked ? "border border-slate-200 bg-transparent italic text-slate-400 dark:border-white/10" : own ? "rounded-br-md bg-brand-600 text-white" : "rounded-bl-md bg-white dark:bg-[#24222e]"}`}>
                          {revoked ? "Tin nhắn đã được thu hồi" : message.content}
                          {!revoked && message.mediaUrl && (message.mediaType === "IMAGE" || message.mediaType === "GIF" ? <img src={absoluteMediaUrl(message.mediaUrl)} alt="Tệp tin nhắn" className="mt-1 max-h-72 rounded-xl object-cover" /> : message.mediaType === "VIDEO" ? <video controls src={absoluteMediaUrl(message.mediaUrl)} className="mt-1 max-h-72 rounded-xl" /> : <span className="mt-1 flex items-center gap-2"><FileText className="h-5 w-5" /> {message.fileName || "Tệp đính kèm"}</span>)}
                        </button>
                        <span className="mt-1 flex items-center gap-1 px-1 text-[9px] text-slate-400">{new Date(message.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}{own && <CheckCheck className={`h-3 w-3 ${message.status === "SEEN" ? "text-brand-500" : ""}`} />}</span>
                      </div>
                      {own && !revoked && !message.id.startsWith("temp-") && <button onClick={() => revokeMutation.mutate(message.id)} className="invisible rounded-full p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-500 group-hover:visible" aria-label="Thu hồi tin nhắn"><Trash2 className="h-3.5 w-3.5" /></button>}
                    </div>
                  );
                })}
                {typingUser && <div className="flex items-center gap-2"><Avatar user={typingUser} size="xs" /><span className="rounded-full bg-white px-3 py-2 text-xs text-slate-500 shadow-sm dark:bg-white/10">{typingUser.fullName} đang nhập…</span></div>}
                <div ref={bottomRef} />
              </div>
            </div>
            <form onSubmit={send} className="border-t border-slate-100 p-3 dark:border-white/10">
              {replyTo && <div className="mb-2 flex items-center justify-between rounded-xl bg-slate-100 px-3 py-2 text-xs dark:bg-white/5"><span>Trả lời: {replyTo.content || "Tệp đính kèm"}</span><button type="button" onClick={() => setReplyTo(null)}>Hủy</button></div>}
              {media.length > 0 && <div className="mb-2"><UploadMedia compact value={media} onChange={setMedia} multiple={false} /></div>}
              <div className="flex items-end gap-1">
                <UploadMedia compact value={media} onChange={setMedia} multiple={false} accept="image/*,video/*,.pdf,.zip,.docx" />
                <div className="relative"><button type="button" onClick={() => setEmojiOpen((value) => !value)} className="rounded-xl p-2.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10" aria-label="Chọn emoji"><Smile className="h-5 w-5" /></button>{emojiOpen && <div className="absolute bottom-12 left-0 z-30 grid grid-cols-4 gap-1 rounded-xl bg-white p-2 shadow-xl dark:bg-[#24222e]">{emojis.map((emoji) => <button type="button" key={emoji} onClick={() => { setContent((current) => `${current}${emoji}`); setEmojiOpen(false); }} className="rounded-lg p-1 text-xl hover:bg-slate-100 dark:hover:bg-white/10">{emoji}</button>)}</div>}</div>
                <textarea value={content} onChange={(event) => handleTyping(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); send(event); } }} rows={1} className="field max-h-28 min-h-10 flex-1 resize-none py-2.5" placeholder="Nhập tin nhắn..." />
                <button type="submit" disabled={!content.trim() && !media.length} className="rounded-xl bg-brand-600 p-2.5 text-white hover:bg-brand-700" aria-label="Gửi tin nhắn"><Send className="h-5 w-5" /></button>
              </div>
            </form>
          </>
        ) : (
          <div className="grid flex-1 place-items-center"><EmptyState title="Chọn một cuộc trò chuyện" description="Tin nhắn của bạn sẽ hiển thị tại đây." /></div>
        )}
      </section>

      <Modal open={newChatOpen} onClose={() => setNewChatOpen(false)} title={groupMode ? "Tạo nhóm chat" : "Tin nhắn mới"} size="sm">
        <div className="mb-4 flex gap-2"><Button size="sm" variant={groupMode ? "ghost" : "primary"} onClick={() => setGroupMode(false)}>Một-một</Button><Button size="sm" variant={groupMode ? "primary" : "ghost"} onClick={() => setGroupMode(true)}><Users className="h-4 w-4" /> Nhóm chat</Button></div>
        {groupMode && <input className="field mb-3" value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder="Tên nhóm chat" />}
        {selectedUsers.length > 0 && <div className="mb-3 flex flex-wrap gap-2">{selectedUsers.map((item) => <button key={item.id} onClick={() => setSelectedUsers((current) => current.filter((userItem) => userItem.id !== item.id))} className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">{item.fullName} ×</button>)}</div>}
        <input className="field" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Tìm theo tên hoặc username..." />
        <div className="mt-3 max-h-72 space-y-1 overflow-y-auto">
          {userResults.data?.map((result) => <button key={result.id} onClick={() => groupMode ? setSelectedUsers((current) => current.some((item) => item.id === result.id) ? current : [...current, result]) : startDirect(result.id)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-slate-100 dark:hover:bg-white/10"><Avatar user={result} size="sm" /><div><p className="text-sm font-bold">{result.fullName}</p><p className="text-xs text-slate-500">@{result.username}</p></div></button>)}
        </div>
        {groupMode && <div className="mt-4 flex justify-end"><Button disabled={selectedUsers.length < 2 || groupName.trim().length < 2} onClick={createGroup}>Tạo nhóm ({selectedUsers.length})</Button></div>}
      </Modal>
    </div>
  );
}
