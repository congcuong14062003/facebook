import { useEffect, useMemo, useState } from "react";
import {
  BriefcaseBusiness,
  GraduationCap,
  MapPin,
  MessageCircle,
  Pencil,
  UserMinus,
  UserPlus,
  UserRoundCheck,
  Users,
} from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Avatar from "../components/common/Avatar";
import Button from "../components/common/Button";
import Modal from "../components/common/Modal";
import UploadMedia from "../components/common/UploadMedia";
import PostCard from "../components/posts/PostCard";
import LoadingSkeleton from "../components/common/LoadingSkeleton";
import EmptyState from "../components/common/EmptyState";
import { useAuth } from "../store/AuthContext";
import { useToast } from "../store/ToastContext";
import { api, apiMessage } from "../services/api";
import { absoluteMediaUrl } from "../utils/format";

export default function ProfilePage() {
  const { username } = useParams();
  const { user: currentUser, refreshUser } = useAuth();
  const { show } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("posts");
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState({});
  const [avatar, setAvatar] = useState([]);
  const [cover, setCover] = useState([]);

  const profileQuery = useQuery({
    queryKey: ["profile", username],
    queryFn: () => api.get(`/users/${username}`).then((response) => response.data.data),
  });
  const profile = profileQuery.data;
  const postsQuery = useQuery({
    queryKey: ["profile-posts", profile?.id],
    queryFn: () => api.get(`/posts/user/${profile.id}`).then((response) => response.data.data),
    enabled: Boolean(profile?.id),
  });
  const own = profile?.id === currentUser.id;

  useEffect(() => {
    if (profile && own) {
      setForm({
        fullName: profile.fullName || "",
        username: profile.username || "",
        bio: profile.profile?.bio || "",
        currentCity: profile.profile?.currentCity || "",
        hometown: profile.profile?.hometown || "",
        workplace: profile.profile?.workplace || "",
        school: profile.profile?.school || "",
      });
    }
  }, [profile, own]);

  const relationMutation = useMutation({
    mutationFn: ({ method, url }) => api({ method, url }),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ["profile", username] });
      show(response.data.message);
    },
    onError: (error) => show(apiMessage(error), "error"),
  });
  const saveMutation = useMutation({
    mutationFn: () =>
      api.patch("/users/me", {
        ...form,
        avatarUrl: avatar[0]?.url || profile.profile?.avatarUrl || null,
        coverUrl: cover[0]?.url || profile.profile?.coverUrl || null,
      }),
    onSuccess: async () => {
      setEditOpen(false);
      await refreshUser();
      queryClient.invalidateQueries({ queryKey: ["profile", username] });
      show("Đã cập nhật trang cá nhân");
    },
    onError: (error) => show(apiMessage(error), "error"),
  });
  const message = async () => {
    try {
      const response = await api.post("/messages/conversations/direct", { userId: profile.id });
      navigate(`/messages/${response.data.data.id}`);
    } catch (error) {
      show(apiMessage(error), "error");
    }
  };

  const mediaPosts = useMemo(
    () => (postsQuery.data || []).filter((post) => post.media?.length),
    [postsQuery.data],
  );

  if (profileQuery.isLoading) return <div className="mx-auto max-w-4xl"><LoadingSkeleton count={2} /></div>;
  if (profileQuery.isError) return <EmptyState title="Không tìm thấy trang cá nhân" description="Tài khoản không tồn tại, đã bị khóa hoặc không thể hiển thị." />;

  const tabs = [
    { key: "posts", label: "Bài viết" },
    { key: "about", label: "Giới thiệu" },
    { key: "media", label: `Ảnh & video (${mediaPosts.length})` },
  ];

  return (
    <div className="mx-auto max-w-4xl">
      <section className="surface overflow-hidden">
        <div
          className="h-48 bg-gradient-to-br from-brand-700 via-brand-500 to-aqua-400 sm:h-72"
          style={profile.profile?.coverUrl ? { backgroundImage: `url(${absoluteMediaUrl(profile.profile.coverUrl)})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}
        />
        <div className="px-5 pb-5 sm:px-8">
          <div className="-mt-14 flex flex-col items-center gap-4 sm:-mt-12 sm:flex-row sm:items-end">
            <Avatar user={profile} size="xl" className="rounded-full ring-4 ring-white dark:ring-[#1b1a24]" />
            <div className="min-w-0 flex-1 pb-1 text-center sm:text-left">
              <h1 className="truncate text-2xl font-black sm:text-3xl">{profile.fullName}</h1>
              <p className="text-sm text-slate-500">@{profile.username} · {profile._count.followers} người theo dõi</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 pb-1">
              {own ? (
                <Button onClick={() => setEditOpen(true)}><Pencil className="h-4 w-4" /> Chỉnh sửa trang cá nhân</Button>
              ) : (
                <>
                  {!profile.relation.friendshipStatus && <Button onClick={() => relationMutation.mutate({ method: "post", url: `/friends/${profile.id}` })}><UserPlus className="h-4 w-4" /> Kết bạn</Button>}
                  {profile.relation.friendshipStatus === "PENDING" && (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        relationMutation.mutate({
                          method: profile.relation.friendshipDirection === "RECEIVED" ? "post" : "delete",
                          url: `/friends/${profile.id}`,
                        })
                      }
                    >
                      <UserRoundCheck className="h-4 w-4" />
                      {profile.relation.friendshipDirection === "RECEIVED" ? "Chấp nhận" : "Đang chờ"}
                    </Button>
                  )}
                  {profile.relation.friendshipStatus === "ACCEPTED" && <Button variant="secondary" onClick={() => relationMutation.mutate({ method: "delete", url: `/friends/${profile.id}` })}><UserMinus className="h-4 w-4" /> Hủy kết bạn</Button>}
                  <Button variant="outline" onClick={message}><MessageCircle className="h-4 w-4" /> Nhắn tin</Button>
                  <Button variant="ghost" onClick={() => relationMutation.mutate({ method: profile.relation.isFollowing ? "delete" : "post", url: `/follows/${profile.id}` })}>
                    {profile.relation.isFollowing ? "Bỏ theo dõi" : "Theo dõi"}
                  </Button>
                  <Button variant="danger" onClick={() => relationMutation.mutate({ method: "post", url: `/users/${profile.id}/block` })}>Chặn</Button>
                </>
              )}
            </div>
          </div>
          <div className="mt-5 flex gap-1 overflow-x-auto border-t border-slate-100 pt-3 dark:border-white/10">
            {tabs.map((item) => <button key={item.key} onClick={() => setTab(item.key)} className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold ${tab === item.key ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300" : "text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"}`}>{item.label}</button>)}
          </div>
        </div>
      </section>

      {tab === "posts" && (
        <div className="mt-5 grid gap-5 lg:grid-cols-[280px,1fr]">
          <aside className="space-y-4">
            <div className="surface p-5"><h2 className="font-bold">Giới thiệu</h2>{profile.profile?.bio && <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">{profile.profile.bio}</p>}<div className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-300">{profile.profile?.workplace && <p className="flex gap-2"><BriefcaseBusiness className="h-5 w-5 shrink-0 text-slate-400" /> {profile.profile.workplace}</p>}{profile.profile?.school && <p className="flex gap-2"><GraduationCap className="h-5 w-5 shrink-0 text-slate-400" /> {profile.profile.school}</p>}{profile.profile?.currentCity && <p className="flex gap-2"><MapPin className="h-5 w-5 shrink-0 text-slate-400" /> Sống tại {profile.profile.currentCity}</p>}</div></div>
            <div className="surface p-5"><div className="flex items-center gap-2"><Users className="h-5 w-5 text-brand-500" /><h2 className="font-bold">Kết nối</h2></div><div className="mt-4 grid grid-cols-2 gap-3 text-center"><div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5"><p className="font-black">{profile._count.followers}</p><p className="text-xs text-slate-500">Theo dõi</p></div><div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5"><p className="font-black">{profile._count.following}</p><p className="text-xs text-slate-500">Đang theo dõi</p></div></div></div>
          </aside>
          <div className="space-y-4">{postsQuery.isLoading && <LoadingSkeleton count={2} />}{postsQuery.data?.map((post) => <PostCard key={post.id} post={post} onRemoved={() => postsQuery.refetch()} />)}{postsQuery.data?.length === 0 && <EmptyState title="Chưa có bài viết" />}</div>
        </div>
      )}
      {tab === "about" && (
        <section className="surface mt-5 p-6"><h2 className="text-lg font-black">Thông tin giới thiệu</h2><dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">{[["Tiểu sử", profile.profile?.bio], ["Thành phố hiện tại", profile.profile?.currentCity], ["Quê quán", profile.profile?.hometown], ["Công việc", profile.profile?.workplace], ["Trường học", profile.profile?.school], ["Tham gia ConnectHub", new Date(profile.createdAt).toLocaleDateString("vi-VN")]].map(([label, value]) => <div key={label} className="rounded-xl bg-slate-50 p-4 dark:bg-white/5"><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 font-semibold">{value || "Chưa cập nhật"}</dd></div>)}</dl></section>
      )}
      {tab === "media" && (
        <section className="surface mt-5 p-5"><h2 className="mb-4 text-lg font-black">Ảnh và video</h2>{mediaPosts.length ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{mediaPosts.flatMap((post) => post.media).map((media) => media.type === "VIDEO" ? <video key={media.id} controls className="aspect-square w-full rounded-xl object-cover" src={absoluteMediaUrl(media.url)} /> : <img key={media.id} className="aspect-square w-full rounded-xl object-cover" src={absoluteMediaUrl(media.url)} alt="" />)}</div> : <EmptyState title="Chưa có ảnh hoặc video" />}</section>
      )}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Chỉnh sửa trang cá nhân" size="lg">
        <div className="grid gap-5 sm:grid-cols-2">
          <label><span className="mb-1 block text-xs font-semibold">Ảnh đại diện</span><UploadMedia value={avatar} onChange={setAvatar} multiple={false} accept="image/*" /></label>
          <label><span className="mb-1 block text-xs font-semibold">Ảnh bìa</span><UploadMedia value={cover} onChange={setCover} multiple={false} accept="image/*" /></label>
          {[["fullName", "Họ và tên"], ["username", "Username"], ["currentCity", "Thành phố hiện tại"], ["hometown", "Quê quán"], ["workplace", "Công việc"], ["school", "Trường học"]].map(([key, label]) => <label key={key}><span className="mb-1 block text-xs font-semibold">{label}</span><input className="field" value={form[key] || ""} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} /></label>)}
          <label className="sm:col-span-2"><span className="mb-1 block text-xs font-semibold">Tiểu sử</span><textarea className="field resize-none" rows={3} value={form.bio || ""} onChange={(event) => setForm((current) => ({ ...current, bio: event.target.value }))} /></label>
        </div>
        <div className="mt-5 flex justify-end gap-2"><Button variant="ghost" onClick={() => setEditOpen(false)}>Hủy</Button><Button loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>Lưu thay đổi</Button></div>
      </Modal>
    </div>
  );
}
