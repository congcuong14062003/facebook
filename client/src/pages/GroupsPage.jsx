import { useState } from "react";
import { LockKeyhole, Plus, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Button from "../components/common/Button";
import Modal from "../components/common/Modal";
import UploadMedia from "../components/common/UploadMedia";
import EmptyState from "../components/common/EmptyState";
import LoadingSkeleton from "../components/common/LoadingSkeleton";
import { api, apiMessage } from "../services/api";
import { useToast } from "../store/ToastContext";
import { absoluteMediaUrl } from "../utils/format";

export default function GroupsPage() {
  const { show } = useToast();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", privacy: "PUBLIC" });
  const [avatar, setAvatar] = useState([]);
  const [cover, setCover] = useState([]);
  const query = useQuery({
    queryKey: ["groups"],
    queryFn: () => api.get("/groups?limit=30").then((response) => response.data.data),
  });
  const createMutation = useMutation({
    mutationFn: () => api.post("/groups", { ...form, avatarUrl: avatar[0]?.url, coverUrl: cover[0]?.url }),
    onSuccess: () => {
      setCreateOpen(false);
      setForm({ name: "", description: "", privacy: "PUBLIC" });
      setAvatar([]);
      setCover([]);
      queryClient.invalidateQueries({ queryKey: ["groups"] });
      show("Đã tạo nhóm cộng đồng");
    },
    onError: (error) => show(apiMessage(error), "error"),
  });
  const joinMutation = useMutation({
    mutationFn: (id) => api.post(`/groups/${id}/join`),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ["groups"] });
      show(response.data.message);
    },
    onError: (error) => show(apiMessage(error), "error"),
  });
  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex items-end justify-between gap-4"><div><h1 className="text-2xl font-black">Nhóm cộng đồng</h1><p className="mt-1 text-sm text-slate-500">Tìm những người cùng sở thích và xây dựng cộng đồng của bạn.</p></div><Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Tạo nhóm</Button></div>
      {query.isLoading && <LoadingSkeleton count={3} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {query.data?.map((group) => {
          const membership = group.members[0];
          return (
            <article key={group.id} className="surface overflow-hidden">
              <Link to={`/groups/${group.slug}`} className="block">
                <div className="h-28 bg-gradient-to-br from-brand-600 to-aqua-400" style={group.coverUrl ? { backgroundImage: `url(${absoluteMediaUrl(group.coverUrl)})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined} />
                <div className="p-4"><div className="flex items-start gap-3">{group.avatarUrl ? <img src={absoluteMediaUrl(group.avatarUrl)} alt="" className="-mt-10 h-16 w-16 rounded-2xl border-4 border-white object-cover dark:border-[#1b1a24]" /> : <span className="-mt-10 grid h-16 w-16 place-items-center rounded-2xl border-4 border-white bg-brand-100 text-2xl font-black text-brand-600 dark:border-[#1b1a24] dark:bg-brand-900">{group.name[0]}</span>}<div className="min-w-0 flex-1"><h2 className="truncate font-black">{group.name}</h2><p className="mt-1 flex items-center gap-1 text-xs text-slate-500">{group.privacy === "PRIVATE" ? <LockKeyhole className="h-3 w-3" /> : <Users className="h-3 w-3" />}{group._count.members} thành viên</p></div></div><p className="mt-3 line-clamp-2 min-h-10 text-sm text-slate-500">{group.description || "Một cộng đồng trên ConnectHub."}</p></div>
              </Link>
              <div className="px-4 pb-4">
                {membership?.status === "ACTIVE" ? <Button variant="secondary" className="w-full" onClick={() => { window.location.href = `/groups/${group.slug}`; }}>Xem nhóm</Button> : membership?.status === "PENDING" ? <Button variant="outline" disabled className="w-full">Đang chờ duyệt</Button> : <Button className="w-full" loading={joinMutation.isPending && joinMutation.variables === group.id} onClick={() => joinMutation.mutate(group.id)}>{group.privacy === "PRIVATE" ? "Yêu cầu tham gia" : "Tham gia nhóm"}</Button>}
              </div>
            </article>
          );
        })}
      </div>
      {query.data?.length === 0 && <EmptyState icon={Users} title="Chưa có nhóm nào" description="Hãy tạo nhóm đầu tiên cho cộng đồng của bạn." />}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Tạo nhóm cộng đồng" size="lg">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="sm:col-span-2"><span className="mb-1 block text-xs font-semibold">Tên nhóm</span><input className="field" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="Ví dụ: Cùng nhau học thiết kế" /></label>
          <label className="sm:col-span-2"><span className="mb-1 block text-xs font-semibold">Mô tả</span><textarea className="field resize-none" rows={3} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></label>
          <label><span className="mb-1 block text-xs font-semibold">Quyền riêng tư</span><select className="field" value={form.privacy} onChange={(event) => setForm((current) => ({ ...current, privacy: event.target.value }))}><option value="PUBLIC">Công khai</option><option value="PRIVATE">Riêng tư</option></select></label>
          <div />
          <label><span className="mb-1 block text-xs font-semibold">Ảnh đại diện nhóm</span><UploadMedia value={avatar} onChange={setAvatar} multiple={false} accept="image/*" /></label>
          <label><span className="mb-1 block text-xs font-semibold">Ảnh bìa nhóm</span><UploadMedia value={cover} onChange={setCover} multiple={false} accept="image/*" /></label>
        </div>
        <div className="mt-5 flex justify-end"><Button disabled={form.name.trim().length < 3} loading={createMutation.isPending} onClick={() => createMutation.mutate()}>Tạo nhóm</Button></div>
      </Modal>
    </div>
  );
}

