import { Bookmark } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import PostCard from "../components/posts/PostCard";
import LoadingSkeleton from "../components/common/LoadingSkeleton";
import EmptyState from "../components/common/EmptyState";
import { api } from "../services/api";

export default function SavedPage() {
  const query = useQuery({
    queryKey: ["saved-posts"],
    queryFn: () => api.get("/posts/saved").then((response) => response.data.data),
  });
  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-5"><h1 className="text-2xl font-black">Bài viết đã lưu</h1><p className="mt-1 text-sm text-slate-500">Bộ sưu tập riêng chỉ bạn nhìn thấy.</p></div>
      {query.isLoading && <LoadingSkeleton count={3} />}
      <div className="space-y-4">{query.data?.map((post) => <PostCard key={post.id} post={post} onRemoved={() => query.refetch()} />)}</div>
      {query.data?.length === 0 && <EmptyState icon={Bookmark} title="Chưa lưu bài viết nào" description="Nhấn “Lưu bài viết” trong menu bài viết để xem lại sau." />}
    </div>
  );
}

