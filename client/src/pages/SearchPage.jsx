import { useEffect, useState } from "react";
import { Hash, Search, Users } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Avatar from "../components/common/Avatar";
import LoadingSkeleton from "../components/common/LoadingSkeleton";
import EmptyState from "../components/common/EmptyState";
import PostCard from "../components/posts/PostCard";
import { useDebounce } from "../hooks/useDebounce";
import { api } from "../services/api";

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const [value, setValue] = useState(params.get("q") || "");
  const debounced = useDebounce(value, 350);
  useEffect(() => {
    if (debounced.trim()) setParams({ q: debounced.trim() }, { replace: true });
  }, [debounced, setParams]);
  const query = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => api.get("/search", { params: { q: debounced } }).then((response) => response.data.data),
    enabled: debounced.trim().length >= 2,
  });
  const data = query.data;
  const empty = data && !data.users.length && !data.posts.length && !data.groups.length && !data.hashtags.length;
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-black">Tìm kiếm</h1>
      <div className="relative mt-4"><Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" /><input autoFocus className="field py-3.5 pl-12 text-base" value={value} onChange={(event) => setValue(event.target.value)} placeholder="Tìm người, bài viết, hashtag hoặc nhóm..." /></div>
      {query.isLoading && <div className="mt-5"><LoadingSkeleton count={2} /></div>}
      {data && (
        <div className="mt-6 space-y-6">
          {data.users.length > 0 && <section className="surface p-5"><h2 className="flex items-center gap-2 font-black"><Users className="h-5 w-5 text-brand-500" /> Mọi người</h2><div className="mt-4 grid gap-3 sm:grid-cols-2">{data.users.map((user) => <Link key={user.id} to={`/profile/${user.username}`} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 hover:bg-brand-50 dark:bg-white/5 dark:hover:bg-brand-500/10"><Avatar user={user} /><div><p className="text-sm font-bold">{user.fullName}</p><p className="text-xs text-slate-500">@{user.username}</p></div></Link>)}</div></section>}
          {data.groups.length > 0 && <section className="surface p-5"><h2 className="font-black">Nhóm cộng đồng</h2><div className="mt-3 grid gap-3 sm:grid-cols-2">{data.groups.map((group) => <Link key={group.id} to={`/groups/${group.slug}`} className="rounded-xl border border-slate-100 p-4 hover:border-brand-300 dark:border-white/10"><p className="font-bold">{group.name}</p><p className="mt-1 text-xs text-slate-500">{group._count.members} thành viên · {group.privacy === "PUBLIC" ? "Công khai" : "Riêng tư"}</p></Link>)}</div></section>}
          {data.hashtags.length > 0 && <section className="surface p-5"><h2 className="flex items-center gap-2 font-black"><Hash className="h-5 w-5 text-brand-500" /> Hashtag</h2><div className="mt-3 flex flex-wrap gap-2">{data.hashtags.map((tag) => <button key={tag} onClick={() => setValue(tag)} className="rounded-full bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-200">{tag}</button>)}</div></section>}
          {data.posts.length > 0 && <section><h2 className="mb-3 font-black">Bài viết</h2><div className="space-y-4">{data.posts.map((post) => <PostCard key={post.id} post={post} />)}</div></section>}
        </div>
      )}
      {empty && <div className="mt-6"><EmptyState icon={Search} title="Không tìm thấy kết quả" description={`Không có nội dung phù hợp với “${debounced}”.`} /></div>}
    </div>
  );
}

