import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import PostCard from "../components/posts/PostCard";
import LoadingSkeleton from "../components/common/LoadingSkeleton";
import EmptyState from "../components/common/EmptyState";
import { api } from "../services/api";

export default function PostDetailPage() {
  const { id } = useParams();
  const query = useQuery({
    queryKey: ["post", id],
    queryFn: () => api.get(`/posts/${id}`).then((response) => response.data.data),
  });
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-5 text-2xl font-black">Chi tiết bài viết</h1>
      {query.isLoading && <LoadingSkeleton />}
      {query.isError && <EmptyState title="Không thể xem bài viết" description="Bài viết không tồn tại hoặc bạn không có quyền truy cập." />}
      {query.data && <PostCard post={query.data} />}
    </div>
  );
}

