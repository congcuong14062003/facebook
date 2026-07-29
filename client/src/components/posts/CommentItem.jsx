import { useState } from "react";
import { Check, MoreHorizontal, Pencil, Reply, Trash2, X } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Avatar from "../common/Avatar";
import { useAuth } from "../../store/AuthContext";
import { useToast } from "../../store/ToastContext";
import { api, apiMessage } from "../../services/api";
import { absoluteMediaUrl, reactionMeta, relativeTime } from "../../utils/format";

export default function CommentItem({ comment, postId, onReply }) {
  const { user } = useAuth();
  const { show } = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [content, setContent] = useState(comment.content || "");
  const [menu, setMenu] = useState(false);
  const [showReplies, setShowReplies] = useState(false);
  const own = comment.authorId === user.id;
  const repliesQuery = useQuery({
    queryKey: ["comment-replies", comment.id],
    queryFn: () => api.get(`/comments/${comment.id}/replies`).then((response) => response.data.data),
    enabled: showReplies,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["comments", postId] });
  const editMutation = useMutation({
    mutationFn: () => api.patch(`/comments/${comment.id}`, { content }),
    onSuccess: () => {
      setEditing(false);
      refresh();
      show("Đã sửa bình luận");
    },
    onError: (error) => show(apiMessage(error), "error"),
  });
  const deleteMutation = useMutation({
    mutationFn: () => api.delete(`/comments/${comment.id}`),
    onSuccess: () => {
      refresh();
      show("Đã xóa bình luận");
    },
    onError: (error) => show(apiMessage(error), "error"),
  });
  const reactionMutation = useMutation({
    mutationFn: () => api.put(`/comments/${comment.id}/reaction`, { type: "LIKE" }),
    onSuccess: refresh,
    onError: (error) => show(apiMessage(error), "error"),
  });

  return (
    <div className="group flex gap-2">
      <Avatar user={comment.author} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="rounded-2xl bg-slate-100 px-3.5 py-2.5 dark:bg-white/[.07]">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-bold">{comment.author.fullName}</span>
            {(own || ["ADMIN", "MODERATOR"].includes(user.role)) && (
              <div className="relative">
                <button onClick={() => setMenu((value) => !value)} aria-label="Tùy chọn bình luận" className="rounded-full p-1 text-slate-400 hover:bg-white dark:hover:bg-white/10">
                  <MoreHorizontal className="h-4 w-4" />
                </button>
                {menu && (
                  <div className="absolute right-0 top-7 z-20 w-36 rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-white/10 dark:bg-[#24222e]">
                    {own && (
                      <button onClick={() => { setEditing(true); setMenu(false); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-white/10">
                        <Pencil className="h-3.5 w-3.5" /> Chỉnh sửa
                      </button>
                    )}
                    <button onClick={() => { setMenu(false); deleteMutation.mutate(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10">
                      <Trash2 className="h-3.5 w-3.5" /> Xóa
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
          {editing ? (
            <div className="mt-1 flex gap-1">
              <input className="field py-1.5" value={content} onChange={(event) => setContent(event.target.value)} autoFocus />
              <button onClick={() => editMutation.mutate()} aria-label="Lưu" className="rounded-lg p-2 text-emerald-600 hover:bg-white"><Check className="h-4 w-4" /></button>
              <button onClick={() => setEditing(false)} aria-label="Hủy" className="rounded-lg p-2 text-slate-500 hover:bg-white"><X className="h-4 w-4" /></button>
            </div>
          ) : (
            <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{comment.content}</p>
          )}
          {comment.mediaUrl && <img src={absoluteMediaUrl(comment.mediaUrl)} alt="Ảnh trong bình luận" className="mt-2 max-h-52 rounded-xl object-cover" />}
        </div>
        <div className="flex items-center gap-3 px-2 pt-1 text-[11px] text-slate-500">
          <button onClick={() => reactionMutation.mutate()} className={comment.viewerReaction ? reactionMeta[comment.viewerReaction].color : "hover:text-brand-600"}>
            {comment.viewerReaction ? `${reactionMeta[comment.viewerReaction].emoji} ${reactionMeta[comment.viewerReaction].label}` : "Thích"}
          </button>
          <button onClick={() => onReply(comment)} className="inline-flex items-center gap-1 hover:text-brand-600">
            <Reply className="h-3 w-3" /> Trả lời
          </button>
          <span>{relativeTime(comment.createdAt)}</span>
          {comment.reactionCount > 0 && <span>· {comment.reactionCount} cảm xúc</span>}
        </div>
        {comment.replyCount > 0 && (
          <button
            onClick={() => setShowReplies((value) => !value)}
            className="ml-2 mt-2 text-xs font-semibold text-brand-600 hover:underline"
          >
            {showReplies ? "Ẩn phản hồi" : `Xem ${comment.replyCount} phản hồi`}
          </button>
        )}
        {showReplies && (
          <div className="mt-3 space-y-3 border-l-2 border-slate-100 pl-3 dark:border-white/10">
            {repliesQuery.isLoading && <p className="text-xs text-slate-500">Đang tải phản hồi...</p>}
            {repliesQuery.data?.map((reply) => (
              <CommentItem key={reply.id} comment={reply} postId={postId} onReply={onReply} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
