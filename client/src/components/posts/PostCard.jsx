import { useEffect, useState } from "react";
import {
  Bookmark,
  BookmarkCheck,
  Copy,
  Earth,
  EyeOff,
  Flag,
  LockKeyhole,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Send,
  Share2,
  Trash2,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Avatar from "../common/Avatar";
import Button from "../common/Button";
import Modal from "../common/Modal";
import ConfirmDialog from "../common/ConfirmDialog";
import UploadMedia from "../common/UploadMedia";
import CommentItem from "./CommentItem";
import { api, apiMessage } from "../../services/api";
import { useAuth } from "../../store/AuthContext";
import { useToast } from "../../store/ToastContext";
import {
  absoluteMediaUrl,
  privacyLabel,
  reactionMeta,
  relativeTime,
} from "../../utils/format";

const PrivacyIcon = ({ privacy }) => {
  const Icon = privacy === "PUBLIC" ? Earth : privacy === "ONLY_ME" ? LockKeyhole : Users;
  return <Icon className="h-3 w-3" aria-hidden="true" />;
};

function MediaGrid({ media = [] }) {
  if (!media.length) return null;
  return (
    <div className={`mt-3 grid overflow-hidden rounded-2xl bg-slate-100 dark:bg-white/5 ${media.length > 1 ? "grid-cols-2 gap-1" : "grid-cols-1"}`}>
      {media.slice(0, 4).map((item, index) => (
        <div key={item.id || item.url} className={`relative ${media.length === 1 ? "max-h-[620px]" : "aspect-square"}`}>
          {item.type === "VIDEO" ? (
            <video controls preload="metadata" className="h-full w-full object-cover" src={absoluteMediaUrl(item.url)} />
          ) : (
            <img loading="lazy" className="h-full w-full object-cover" src={absoluteMediaUrl(item.url)} alt={`Nội dung bài viết ${index + 1}`} />
          )}
          {index === 3 && media.length > 4 && (
            <div className="absolute inset-0 grid place-items-center bg-slate-950/60 text-2xl font-bold text-white">+{media.length - 4}</div>
          )}
        </div>
      ))}
    </div>
  );
}

export default function PostCard({ post, onRemoved }) {
  const { user } = useAuth();
  const { show } = useToast();
  const queryClient = useQueryClient();
  const [localPost, setLocalPost] = useState(post);
  const [menu, setMenu] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [comment, setComment] = useState("");
  const [commentMedia, setCommentMedia] = useState([]);
  const [replyTo, setReplyTo] = useState(null);
  const [reactionPicker, setReactionPicker] = useState(false);
  const [reactionModal, setReactionModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editContent, setEditContent] = useState(post.content || "");

  useEffect(() => setLocalPost(post), [post]);
  const own = user.id === localPost.authorId;

  const commentsQuery = useQuery({
    queryKey: ["comments", localPost.id],
    queryFn: () => api.get(`/posts/${localPost.id}/comments`).then((response) => response.data.data),
    enabled: showComments,
  });
  const reactionsQuery = useQuery({
    queryKey: ["post-reactions", localPost.id],
    queryFn: () => api.get(`/posts/${localPost.id}/reactions`).then((response) => response.data.data),
    enabled: reactionModal,
  });

  const actionMutation = useMutation({
    mutationFn: ({ method, url, data }) => api({ method, url, data }),
    onError: (error) => show(apiMessage(error), "error"),
  });

  const react = async (type) => {
    const previous = localPost;
    const removing = localPost.viewerReaction === type;
    setLocalPost((current) => ({
      ...current,
      viewerReaction: removing ? null : type,
      reactionCount: Math.max(0, current.reactionCount + (current.viewerReaction ? 0 : 1) - (removing ? 1 : 0)),
    }));
    setReactionPicker(false);
    try {
      if (removing) await api.delete(`/posts/${localPost.id}/reactions`);
      else await api.put(`/posts/${localPost.id}/reactions`, { type });
    } catch (error) {
      setLocalPost(previous);
      show(apiMessage(error), "error");
    }
  };

  const toggleSave = async () => {
    const previous = localPost.isSaved;
    setLocalPost((current) => ({ ...current, isSaved: !current.isSaved }));
    try {
      if (previous) await api.delete(`/posts/${localPost.id}/save`);
      else await api.post(`/posts/${localPost.id}/save`);
      show(previous ? "Đã bỏ lưu bài viết" : "Đã lưu bài viết");
    } catch (error) {
      setLocalPost((current) => ({ ...current, isSaved: previous }));
      show(apiMessage(error), "error");
    }
  };

  const submitComment = async (event) => {
    event.preventDefault();
    if (!comment.trim() && !commentMedia.length) return;
    try {
      await api.post(`/posts/${localPost.id}/comments`, {
        content: comment,
        parentId: replyTo?.id || null,
        mediaUrl: commentMedia[0]?.url || null,
        mediaType: commentMedia[0]?.type === "IMAGE" ? "IMAGE" : commentMedia[0] ? "GIF" : null,
      });
      setComment("");
      setCommentMedia([]);
      setReplyTo(null);
      setLocalPost((current) => ({ ...current, commentCount: current.commentCount + 1 }));
      queryClient.invalidateQueries({ queryKey: ["comments", localPost.id] });
      if (replyTo?.id) queryClient.invalidateQueries({ queryKey: ["comment-replies", replyTo.id] });
    } catch (error) {
      show(apiMessage(error), "error");
    }
  };

  const share = () =>
    actionMutation.mutate(
      { method: "post", url: `/posts/${localPost.id}/share`, data: { privacy: "PUBLIC" } },
      {
        onSuccess: () => {
          setLocalPost((current) => ({ ...current, shareCount: current.shareCount + 1 }));
          queryClient.invalidateQueries({ queryKey: ["feed"] });
          show("Đã chia sẻ bài viết");
        },
      },
    );

  const copyLink = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/posts/${localPost.id}`);
    setMenu(false);
    show("Đã sao chép liên kết");
  };

  const edit = () =>
    actionMutation.mutate(
      { method: "patch", url: `/posts/${localPost.id}`, data: { content: editContent } },
      {
        onSuccess: (response) => {
          setLocalPost(response.data.data);
          setEditOpen(false);
          show("Đã cập nhật bài viết");
        },
      },
    );

  const deletePost = () =>
    actionMutation.mutate(
      { method: "delete", url: `/posts/${localPost.id}` },
      {
        onSuccess: () => {
          setDeleteConfirm(false);
          onRemoved?.(localPost.id);
          queryClient.invalidateQueries({ queryKey: ["feed"] });
          show("Đã xóa bài viết");
        },
      },
    );

  const hide = () =>
    actionMutation.mutate(
      { method: "post", url: `/posts/${localPost.id}/hide` },
      {
        onSuccess: () => {
          setMenu(false);
          onRemoved?.(localPost.id);
          queryClient.invalidateQueries({ queryKey: ["feed"] });
          show("Đã ẩn bài viết");
        },
      },
    );

  const report = () =>
    actionMutation.mutate(
      { method: "post", url: `/posts/${localPost.id}/report`, data: { reason: "Nội dung không phù hợp" } },
      {
        onSuccess: () => {
          setMenu(false);
          show("Báo cáo đã được gửi");
        },
      },
    );

  return (
    <article className="surface animate-fade-in overflow-visible">
      <div className="flex items-start gap-3 p-4 pb-2">
        <Link to={`/profile/${localPost.author.username}`}><Avatar user={localPost.author} /></Link>
        <div className="min-w-0 flex-1">
          <Link to={`/profile/${localPost.author.username}`} className="text-sm font-bold hover:text-brand-600">
            {localPost.author.fullName}
          </Link>
          {localPost.feeling && <span className="text-sm text-slate-500"> · {localPost.feeling}</span>}
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Link to={`/posts/${localPost.id}`} className="hover:underline">{relativeTime(localPost.createdAt)}</Link>
            <span>·</span>
            <span className="inline-flex items-center gap-1" title={privacyLabel[localPost.privacy]}>
              <PrivacyIcon privacy={localPost.privacy} />
              {privacyLabel[localPost.privacy]}
            </span>
            {localPost.location && <><span>·</span><span>{localPost.location}</span></>}
          </div>
        </div>
        <div className="relative">
          <button onClick={() => setMenu((value) => !value)} className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10" aria-label="Tùy chọn bài viết">
            <MoreHorizontal className="h-5 w-5" />
          </button>
          {menu && (
            <div className="absolute right-0 top-10 z-30 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xl dark:border-white/10 dark:bg-[#24222e]">
              <button onClick={toggleSave} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-slate-100 dark:hover:bg-white/10">
                {localPost.isSaved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />} {localPost.isSaved ? "Bỏ lưu bài viết" : "Lưu bài viết"}
              </button>
              <button onClick={copyLink} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-slate-100 dark:hover:bg-white/10"><Copy className="h-4 w-4" /> Sao chép liên kết</button>
              {own ? (
                <>
                  <button onClick={() => { setMenu(false); setEditOpen(true); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-slate-100 dark:hover:bg-white/10"><Pencil className="h-4 w-4" /> Chỉnh sửa</button>
                  <button onClick={() => { setMenu(false); setDeleteConfirm(true); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"><Trash2 className="h-4 w-4" /> Xóa bài viết</button>
                </>
              ) : (
                <>
                  <button onClick={hide} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-slate-100 dark:hover:bg-white/10"><EyeOff className="h-4 w-4" /> Ẩn bài viết</button>
                  <button onClick={report} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"><Flag className="h-4 w-4" /> Báo cáo</button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {localPost.content && <p className="whitespace-pre-wrap break-words px-4 py-2 text-[15px] leading-6">{localPost.content}</p>}
      <MediaGrid media={localPost.media} />
      {localPost.originalPost && (
        <div className="mx-4 mt-3 rounded-2xl border border-slate-200 p-4 dark:border-white/10">
          <div className="flex items-center gap-2">
            <Avatar user={localPost.originalPost.author} size="sm" />
            <div><p className="text-sm font-bold">{localPost.originalPost.author.fullName}</p><p className="text-xs text-slate-500">{relativeTime(localPost.originalPost.createdAt)}</p></div>
          </div>
          {localPost.originalPost.content && <p className="mt-3 text-sm">{localPost.originalPost.content}</p>}
          <MediaGrid media={localPost.originalPost.media} />
        </div>
      )}

      <div className="mx-4 flex items-center justify-between border-b border-slate-100 py-3 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
        <button onClick={() => setReactionModal(true)} disabled={!localPost.reactionCount} className="hover:text-brand-600 hover:underline">
          {localPost.reactionCount > 0 ? `👍 💜 ${localPost.reactionCount} cảm xúc` : "Chưa có cảm xúc"}
        </button>
        <div className="flex gap-3">
          <button onClick={() => setShowComments(true)} className="hover:underline">{localPost.commentCount} bình luận</button>
          <span>{localPost.shareCount} lượt chia sẻ</span>
        </div>
      </div>

      <div className="grid grid-cols-3 px-2 py-1.5">
        <div className="relative">
          <button
            onClick={() => localPost.viewerReaction ? react(localPost.viewerReaction) : react("LIKE")}
            onMouseEnter={() => setReactionPicker(true)}
            className={`flex w-full items-center justify-center gap-2 rounded-xl py-2 text-sm font-semibold transition hover:bg-slate-100 dark:hover:bg-white/10 ${
              localPost.viewerReaction ? reactionMeta[localPost.viewerReaction].color : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <span>{localPost.viewerReaction ? reactionMeta[localPost.viewerReaction].emoji : "♡"}</span>
            {localPost.viewerReaction ? reactionMeta[localPost.viewerReaction].label : "Thích"}
          </button>
          {reactionPicker && (
            <div onMouseLeave={() => setReactionPicker(false)} className="absolute bottom-10 left-0 z-20 flex gap-1 rounded-full border border-slate-200 bg-white p-2 shadow-xl dark:border-white/10 dark:bg-[#24222e]">
              {Object.entries(reactionMeta).map(([type, meta]) => (
                <button key={type} onClick={() => react(type)} title={meta.label} className="text-2xl transition hover:-translate-y-1 hover:scale-125">{meta.emoji}</button>
              ))}
            </div>
          )}
        </div>
        <button onClick={() => setShowComments((value) => !value)} className="flex items-center justify-center gap-2 rounded-xl py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"><MessageCircle className="h-5 w-5" /> Bình luận</button>
        <button onClick={share} disabled={actionMutation.isPending} className="flex items-center justify-center gap-2 rounded-xl py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"><Share2 className="h-5 w-5" /> Chia sẻ</button>
      </div>

      {showComments && (
        <div className="border-t border-slate-100 p-4 dark:border-white/10">
          <form onSubmit={submitComment} className="mb-4 flex items-end gap-2">
            <Avatar user={user} size="sm" />
            <div className="min-w-0 flex-1">
              {replyTo && <div className="mb-1 flex items-center justify-between px-2 text-[11px] text-brand-600"><span>Đang trả lời {replyTo.author.fullName}</span><button type="button" onClick={() => setReplyTo(null)}>Hủy</button></div>}
              <div className="flex items-center rounded-2xl bg-slate-100 pr-1 dark:bg-white/[.07]">
                <input value={comment} onChange={(event) => setComment(event.target.value)} className="min-w-0 flex-1 bg-transparent px-4 py-2.5 text-sm outline-none" placeholder="Viết bình luận..." aria-label="Nội dung bình luận" />
                <UploadMedia compact value={commentMedia} onChange={setCommentMedia} multiple={false} accept="image/*" />
                <button type="submit" disabled={!comment.trim() && !commentMedia.length} className="rounded-full p-2 text-brand-600 hover:bg-white dark:hover:bg-white/10" aria-label="Gửi bình luận"><Send className="h-4 w-4" /></button>
              </div>
            </div>
          </form>
          <div className="space-y-4">
            {commentsQuery.isLoading && <p className="text-center text-xs text-slate-500">Đang tải bình luận...</p>}
            {commentsQuery.data?.map((item) => <CommentItem key={item.id} comment={item} postId={localPost.id} onReply={setReplyTo} />)}
            {commentsQuery.data?.length === 0 && <p className="text-center text-xs text-slate-500">Hãy là người đầu tiên bình luận.</p>}
          </div>
        </div>
      )}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Chỉnh sửa bài viết">
        <textarea className="field min-h-36 resize-none" value={editContent} onChange={(event) => setEditContent(event.target.value)} />
        <div className="mt-4 flex justify-end gap-2"><Button variant="ghost" onClick={() => setEditOpen(false)}>Hủy</Button><Button loading={actionMutation.isPending} onClick={edit}>Lưu thay đổi</Button></div>
      </Modal>
      <Modal open={reactionModal} onClose={() => setReactionModal(false)} title="Cảm xúc về bài viết" size="sm">
        <div className="space-y-2">
          {reactionsQuery.isLoading && <p className="text-sm text-slate-500">Đang tải...</p>}
          {reactionsQuery.data?.map((reaction) => (
            <div key={reaction.id} className="flex items-center gap-3 py-1"><Avatar user={reaction.user} size="sm" /><span className="flex-1 text-sm font-semibold">{reaction.user.fullName}</span><span className="text-xl">{reactionMeta[reaction.type].emoji}</span></div>
          ))}
        </div>
      </Modal>
      <ConfirmDialog open={deleteConfirm} onClose={() => setDeleteConfirm(false)} onConfirm={deletePost} loading={actionMutation.isPending} title="Xóa bài viết?" description="Bài viết sẽ được ẩn khỏi ConnectHub. Quản trị viên vẫn có thể khôi phục khi cần." confirmLabel="Xóa bài viết" />
    </article>
  );
}
