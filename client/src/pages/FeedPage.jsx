import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { useInfiniteQuery } from "@tanstack/react-query";
import Composer from "../components/posts/Composer";
import PostCard from "../components/posts/PostCard";
import StoryStrip from "../components/stories/StoryStrip";
import LoadingSkeleton from "../components/common/LoadingSkeleton";
import EmptyState from "../components/common/EmptyState";
import Button from "../components/common/Button";
import { api } from "../services/api";

export default function FeedPage() {
  const [hiddenIds, setHiddenIds] = useState([]);
  const [showTop, setShowTop] = useState(false);
  const feed = useInfiniteQuery({
    queryKey: ["feed"],
    queryFn: ({ pageParam }) =>
      api.get("/posts/feed", { params: { cursor: pageParam, limit: 10 } }).then((response) => response.data),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.meta.hasMore ? lastPage.meta.nextCursor : undefined,
  });

  useEffect(() => {
    const onScroll = () => {
      setShowTop(window.scrollY > 600);
      if (
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 500 &&
        feed.hasNextPage &&
        !feed.isFetchingNextPage
      ) {
        feed.fetchNextPage();
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [feed]);

  const posts = feed.data?.pages.flatMap((page) => page.data).filter((post) => !hiddenIds.includes(post.id)) || [];
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <StoryStrip />
      <Composer />
      {feed.isLoading && <LoadingSkeleton count={3} />}
      {feed.isError && (
        <EmptyState title="Không thể tải bảng tin" description="Đã có lỗi kết nối. Hãy thử tải lại." action={<Button onClick={() => feed.refetch()}>Thử lại</Button>} />
      )}
      {posts.map((post) => <PostCard key={post.id} post={post} onRemoved={(id) => setHiddenIds((current) => [...current, id])} />)}
      {!feed.isLoading && !feed.isError && posts.length === 0 && <EmptyState title="Bảng tin đang yên ắng" description="Hãy kết bạn, theo dõi mọi người hoặc đăng bài viết đầu tiên." />}
      {feed.isFetchingNextPage && <LoadingSkeleton />}
      {!feed.hasNextPage && posts.length > 0 && <p className="py-5 text-center text-xs text-slate-400">Bạn đã xem hết bài viết mới.</p>}
      {showTop && <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="fixed bottom-20 right-4 z-40 rounded-full bg-brand-600 p-3 text-white shadow-glow hover:bg-brand-700 lg:bottom-6" aria-label="Quay lại đầu trang"><ArrowUp className="h-5 w-5" /></button>}
    </div>
  );
}

