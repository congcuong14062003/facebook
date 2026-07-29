import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Trash2, X } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Avatar from "../common/Avatar";
import Modal from "../common/Modal";
import UploadMedia from "../common/UploadMedia";
import Button from "../common/Button";
import { api, apiMessage } from "../../services/api";
import { useAuth } from "../../store/AuthContext";
import { useToast } from "../../store/ToastContext";
import { absoluteMediaUrl, relativeTime } from "../../utils/format";

export default function StoryStrip() {
  const { user } = useAuth();
  const { show } = useToast();
  const queryClient = useQueryClient();
  const [activeIndex, setActiveIndex] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [media, setMedia] = useState([]);
  const [caption, setCaption] = useState("");
  const query = useQuery({
    queryKey: ["stories"],
    queryFn: () => api.get("/stories").then((response) => response.data.data),
  });
  const stories = query.data || [];

  const createMutation = useMutation({
    mutationFn: () =>
      api.post("/stories", {
        mediaUrl: media[0].url,
        mediaType: media[0].type,
        caption,
        privacy: "FRIENDS",
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setMedia([]);
      setCaption("");
      queryClient.invalidateQueries({ queryKey: ["stories"] });
      show("Đã đăng story");
    },
    onError: (error) => show(apiMessage(error), "error"),
  });
  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/stories/${id}`),
    onSuccess: () => {
      setActiveIndex(null);
      queryClient.invalidateQueries({ queryKey: ["stories"] });
      show("Đã xóa story");
    },
    onError: (error) => show(apiMessage(error), "error"),
  });

  useEffect(() => {
    if (activeIndex === null || !stories[activeIndex]) return undefined;
    api.post(`/stories/${stories[activeIndex].id}/view`).catch(() => {});
    const timer = window.setTimeout(
      () => setActiveIndex((index) => (index < stories.length - 1 ? index + 1 : null)),
      5000,
    );
    return () => window.clearTimeout(timer);
  }, [activeIndex, stories]);

  return (
    <>
      <div className="flex gap-3 overflow-x-auto pb-2" aria-label="Story">
        <button onClick={() => setCreateOpen(true)} className="relative h-44 w-28 shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-brand-100 to-aqua-400/30 text-left shadow-card dark:from-brand-900 dark:to-aqua-500/20">
          <div className="absolute inset-x-0 bottom-0 bg-white p-3 pt-5 text-center text-xs font-bold dark:bg-[#1b1a24]">Tạo story</div>
          <span className="absolute bottom-10 left-1/2 grid h-9 w-9 -translate-x-1/2 place-items-center rounded-full border-4 border-white bg-brand-600 text-white dark:border-[#1b1a24]"><Plus className="h-5 w-5" /></span>
          <div className="p-3"><Avatar user={user} size="sm" /></div>
        </button>
        {stories.map((story, index) => (
          <button key={story.id} onClick={() => setActiveIndex(index)} className="relative h-44 w-28 shrink-0 overflow-hidden rounded-2xl bg-slate-800 text-left shadow-card">
            {story.mediaType === "VIDEO" ? (
              <video src={absoluteMediaUrl(story.mediaUrl)} className="h-full w-full object-cover opacity-85" />
            ) : (
              <img src={absoluteMediaUrl(story.mediaUrl)} className="h-full w-full object-cover opacity-85 transition hover:scale-105" alt="" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-slate-950/20" />
            <div className="absolute left-3 top-3"><Avatar user={story.author} size="sm" className={story.viewed ? "opacity-80" : "ring-2 ring-brand-400 rounded-full"} /></div>
            <span className="absolute inset-x-3 bottom-3 line-clamp-2 text-xs font-bold text-white">{story.author.fullName}</span>
          </button>
        ))}
      </div>

      {activeIndex !== null && stories[activeIndex] && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/95">
          <div className="relative h-full w-full max-w-lg overflow-hidden bg-slate-900 sm:h-[90vh] sm:rounded-3xl">
            <div className="absolute inset-x-3 top-3 z-20 h-1 overflow-hidden rounded-full bg-white/30"><div key={stories[activeIndex].id} className="story-progress h-full bg-white" /></div>
            <div className="absolute inset-x-4 top-7 z-20 flex items-center gap-3 text-white">
              <Avatar user={stories[activeIndex].author} size="sm" />
              <div className="flex-1"><p className="text-sm font-bold">{stories[activeIndex].author.fullName}</p><p className="text-[11px] text-white/70">{relativeTime(stories[activeIndex].createdAt)}</p></div>
              {stories[activeIndex].authorId === user.id && <button onClick={() => deleteMutation.mutate(stories[activeIndex].id)} aria-label="Xóa story" className="rounded-full p-2 hover:bg-white/10"><Trash2 className="h-5 w-5" /></button>}
              <button onClick={() => setActiveIndex(null)} aria-label="Đóng story" className="rounded-full p-2 hover:bg-white/10"><X className="h-6 w-6" /></button>
            </div>
            {stories[activeIndex].mediaType === "VIDEO" ? (
              <video autoPlay muted controls className="h-full w-full object-contain" src={absoluteMediaUrl(stories[activeIndex].mediaUrl)} />
            ) : (
              <img className="h-full w-full object-contain" src={absoluteMediaUrl(stories[activeIndex].mediaUrl)} alt="Story" />
            )}
            {stories[activeIndex].caption && <p className="absolute inset-x-8 bottom-10 rounded-xl bg-slate-950/50 p-3 text-center text-sm text-white backdrop-blur">{stories[activeIndex].caption}</p>}
            <button disabled={activeIndex === 0} onClick={() => setActiveIndex((index) => index - 1)} className="absolute left-3 top-1/2 rounded-full bg-slate-950/50 p-2 text-white disabled:hidden" aria-label="Story trước"><ChevronLeft /></button>
            <button onClick={() => setActiveIndex((index) => (index < stories.length - 1 ? index + 1 : null))} className="absolute right-3 top-1/2 rounded-full bg-slate-950/50 p-2 text-white" aria-label="Story tiếp theo"><ChevronRight /></button>
          </div>
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Tạo story" size="sm">
        <UploadMedia value={media} onChange={setMedia} multiple={false} accept="image/*,video/mp4,video/webm" />
        <textarea value={caption} onChange={(event) => setCaption(event.target.value)} className="field mt-3 resize-none" rows={2} placeholder="Viết chú thích..." maxLength={300} />
        <div className="mt-4 flex justify-end"><Button disabled={!media.length} loading={createMutation.isPending} onClick={() => createMutation.mutate()}>Chia sẻ story</Button></div>
      </Modal>
    </>
  );
}

