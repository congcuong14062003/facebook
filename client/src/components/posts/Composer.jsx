import { useState } from "react";
import { MapPin, SmilePlus, Users } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Avatar from "../common/Avatar";
import Button from "../common/Button";
import UploadMedia from "../common/UploadMedia";
import { useAuth } from "../../store/AuthContext";
import { useToast } from "../../store/ToastContext";
import { api, apiMessage } from "../../services/api";

export default function Composer({ onCreated, groupId }) {
  const { user } = useAuth();
  const { show } = useToast();
  const queryClient = useQueryClient();
  const [content, setContent] = useState("");
  const [privacy, setPrivacy] = useState("PUBLIC");
  const [media, setMedia] = useState([]);
  const [expanded, setExpanded] = useState(false);
  const [feeling, setFeeling] = useState("");
  const [location, setLocation] = useState("");

  const mutation = useMutation({
    mutationFn: async () => {
      if (groupId) {
        return api.post(`/groups/${groupId}/posts`, {
          content,
          media: media.map(({ url, type }) => ({ url, type })),
        });
      }
      return api.post("/posts", {
        content,
        privacy,
        feeling: feeling || null,
        location: location || null,
        media: media.map(({ url, type, publicId, width, height, duration }) => ({
          url,
          type,
          publicId,
          width,
          height,
          duration,
        })),
      });
    },
    onSuccess: (response) => {
      setContent("");
      setMedia([]);
      setFeeling("");
      setLocation("");
      setExpanded(false);
      queryClient.invalidateQueries({ queryKey: groupId ? ["group-posts", groupId] : ["feed"] });
      onCreated?.(response.data.data);
      show(response.data.message || "Đã đăng bài viết");
    },
    onError: (error) => show(apiMessage(error, "Không thể đăng bài"), "error"),
  });

  const submit = (event) => {
    event.preventDefault();
    if (!content.trim() && media.length === 0) {
      show("Hãy viết nội dung hoặc chọn ảnh/video", "info");
      return;
    }
    mutation.mutate();
  };

  return (
    <form onSubmit={submit} className="surface p-4">
      <div className="flex items-start gap-3">
        <Avatar user={user} />
        <textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          onFocus={() => setExpanded(true)}
          rows={expanded ? 3 : 1}
          className="field min-h-11 flex-1 resize-none"
          placeholder={groupId ? "Chia sẻ điều gì đó với nhóm..." : `${user?.fullName?.split(" ").at(-1) || "Bạn"} ơi, bạn đang nghĩ gì?`}
          aria-label="Nội dung bài viết"
        />
      </div>
      {expanded && (
        <div className="mt-3 animate-fade-in pl-0 sm:pl-14">
          {!groupId && (
            <div className="mb-3 flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-white/5">
                <Users className="h-4 w-4 text-brand-500" />
                <span className="sr-only">Quyền riêng tư</span>
                <select
                  value={privacy}
                  onChange={(event) => setPrivacy(event.target.value)}
                  className="bg-transparent outline-none"
                >
                  <option value="PUBLIC">Công khai</option>
                  <option value="FRIENDS">Bạn bè</option>
                  <option value="ONLY_ME">Chỉ mình tôi</option>
                </select>
              </label>
              <label className="inline-flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-white/5">
                <SmilePlus className="h-4 w-4 text-amber-500" />
                <input
                  value={feeling}
                  onChange={(event) => setFeeling(event.target.value)}
                  className="w-36 bg-transparent outline-none"
                  placeholder="Cảm xúc / hoạt động"
                  maxLength={80}
                />
              </label>
              <label className="inline-flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-white/5">
                <MapPin className="h-4 w-4 text-rose-500" />
                <input
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  className="w-32 bg-transparent outline-none"
                  placeholder="Vị trí"
                  maxLength={150}
                />
              </label>
            </div>
          )}
          <UploadMedia value={media} onChange={setMedia} />
          <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-white/10">
            <Button variant="ghost" onClick={() => setExpanded(false)}>Thu gọn</Button>
            <Button type="submit" loading={mutation.isPending}>
              {groupId ? "Đăng vào nhóm" : "Đăng bài"}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}

