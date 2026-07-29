import { useState } from "react";
import { Check, LockKeyhole, LogOut, Users, X } from "lucide-react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Button from "../components/common/Button";
import Avatar from "../components/common/Avatar";
import Composer from "../components/posts/Composer";
import PostCard from "../components/posts/PostCard";
import LoadingSkeleton from "../components/common/LoadingSkeleton";
import EmptyState from "../components/common/EmptyState";
import { api, apiMessage } from "../services/api";
import { useToast } from "../store/ToastContext";
import { absoluteMediaUrl } from "../utils/format";

export default function GroupDetailPage() {
  const { slug } = useParams();
  const { show } = useToast();
  const queryClient = useQueryClient();
  const [showRequests, setShowRequests] = useState(false);
  const groupQuery = useQuery({
    queryKey: ["group", slug],
    queryFn: () => api.get(`/groups/${slug}`).then((response) => response.data.data),
  });
  const group = groupQuery.data;
  const membership = group?.viewerMembership;
  const activeMember = membership?.status === "ACTIVE";
  const canManage = activeMember && ["OWNER", "ADMIN", "MODERATOR"].includes(membership.role);
  const postsQuery = useQuery({
    queryKey: ["group-posts", group?.id],
    queryFn: () => api.get(`/groups/${group.id}/posts`).then((response) => response.data.data),
    enabled: Boolean(group?.id && (group.privacy === "PUBLIC" || activeMember)),
  });
  const requestsQuery = useQuery({
    queryKey: ["group-requests", group?.id],
    queryFn: () => api.get(`/groups/${group.id}/requests`).then((response) => response.data.data),
    enabled: Boolean(group?.id && canManage && showRequests),
  });
  const actionMutation = useMutation({
    mutationFn: ({ method, url }) => api({ method, url }),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ["group", slug] });
      queryClient.invalidateQueries({ queryKey: ["group-requests", group?.id] });
      show(response.data.message);
    },
    onError: (error) => show(apiMessage(error), "error"),
  });
  if (groupQuery.isLoading) return <LoadingSkeleton count={2} />;
  if (groupQuery.isError) return <EmptyState title="Không tìm thấy nhóm" />;
  return (
    <div className="mx-auto max-w-5xl">
      <section className="surface overflow-hidden">
        <div className="h-52 bg-gradient-to-br from-brand-700 to-aqua-400 sm:h-72" style={group.coverUrl ? { backgroundImage: `url(${absoluteMediaUrl(group.coverUrl)})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined} />
        <div className="p-5 sm:px-8">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-end">
            {group.avatarUrl ? <img src={absoluteMediaUrl(group.avatarUrl)} alt="" className="-mt-16 h-28 w-28 rounded-3xl border-4 border-white object-cover dark:border-[#1b1a24]" /> : <span className="-mt-16 grid h-28 w-28 place-items-center rounded-3xl border-4 border-white bg-brand-100 text-4xl font-black text-brand-600 dark:border-[#1b1a24]">{group.name[0]}</span>}
            <div className="min-w-0 flex-1"><h1 className="text-2xl font-black sm:text-3xl">{group.name}</h1><p className="mt-1 flex items-center gap-1 text-sm text-slate-500">{group.privacy === "PRIVATE" ? <LockKeyhole className="h-4 w-4" /> : <Users className="h-4 w-4" />}{group.privacy === "PRIVATE" ? "Nhóm riêng tư" : "Nhóm công khai"} · {group._count.members} thành viên</p></div>
            {!activeMember ? <Button disabled={membership?.status === "PENDING"} loading={actionMutation.isPending} onClick={() => actionMutation.mutate({ method: "post", url: `/groups/${group.id}/join` })}>{membership?.status === "PENDING" ? "Đang chờ duyệt" : "Tham gia nhóm"}</Button> : membership.role !== "OWNER" && <Button variant="outline" onClick={() => actionMutation.mutate({ method: "delete", url: `/groups/${group.id}/leave` })}><LogOut className="h-4 w-4" /> Rời nhóm</Button>}
          </div>
          {group.description && <p className="mt-5 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">{group.description}</p>}
          {canManage && <button onClick={() => setShowRequests((value) => !value)} className="mt-4 text-sm font-semibold text-brand-600">Yêu cầu tham gia</button>}
        </div>
      </section>
      {showRequests && canManage && (
        <section className="surface mt-5 p-5"><h2 className="font-black">Yêu cầu tham gia</h2><div className="mt-3 space-y-2">{requestsQuery.data?.map((request) => <div key={request.id} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 dark:bg-white/5"><Avatar user={request.user} size="sm" /><span className="flex-1 text-sm font-bold">{request.user.fullName}</span><button onClick={() => actionMutation.mutate({ method: "patch", url: `/groups/${group.id}/requests/${request.id}/approve` })} className="rounded-lg p-2 text-emerald-600 hover:bg-emerald-50"><Check className="h-4 w-4" /></button><button onClick={() => actionMutation.mutate({ method: "patch", url: `/groups/${group.id}/requests/${request.id}/reject` })} className="rounded-lg p-2 text-red-600 hover:bg-red-50"><X className="h-4 w-4" /></button></div>)}{requestsQuery.data?.length === 0 && <p className="text-sm text-slate-500">Không có yêu cầu đang chờ.</p>}</div></section>
      )}
      {(activeMember || group.privacy === "PUBLIC") && (
        <div className="mx-auto mt-5 max-w-2xl space-y-4">
          {activeMember && <Composer groupId={group.id} />}
          {postsQuery.isLoading && <LoadingSkeleton count={2} />}
          {postsQuery.data?.map((record) => <div key={record.id} className="relative">{record.status !== "APPROVED" && <span className="absolute right-16 top-4 z-10 rounded-full bg-amber-100 px-3 py-1 text-[10px] font-bold text-amber-700">{record.status === "PENDING" ? "Đang chờ duyệt" : "Đã từ chối"}</span>}<PostCard post={record.post} onRemoved={() => postsQuery.refetch()} />{canManage && record.status === "PENDING" && <div className="surface -mt-2 flex justify-end gap-2 rounded-t-none border-t-0 p-3"><Button size="sm" variant="danger" onClick={() => actionMutation.mutate({ method: "patch", url: `/groups/${group.id}/posts/${record.id}/reject` })}>Từ chối</Button><Button size="sm" onClick={() => actionMutation.mutate({ method: "patch", url: `/groups/${group.id}/posts/${record.id}/approve` })}>Duyệt bài</Button></div>}</div>)}
          {postsQuery.data?.length === 0 && <EmptyState title="Nhóm chưa có bài viết" description="Hãy bắt đầu một cuộc trò chuyện tích cực." />}
        </div>
      )}
      {!activeMember && group.privacy === "PRIVATE" && <div className="mt-5"><EmptyState icon={LockKeyhole} title="Đây là nhóm riêng tư" description="Tham gia nhóm để xem và chia sẻ bài viết." /></div>}
    </div>
  );
}

