import { Bell, CheckCheck } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import Avatar from "../components/common/Avatar";
import Button from "../components/common/Button";
import LoadingSkeleton from "../components/common/LoadingSkeleton";
import EmptyState from "../components/common/EmptyState";
import { api } from "../services/api";
import { relativeTime } from "../utils/format";

export default function NotificationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["notifications", "all"],
    queryFn: () => api.get("/notifications?limit=50").then((response) => response.data),
  });
  const markAll = useMutation({
    mutationFn: () => api.patch("/notifications/read-all"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const openNotification = async (notification) => {
    if (!notification.readAt) await api.patch(`/notifications/${notification.id}/read`);
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
    if (notification.url) navigate(notification.url);
  };
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex items-end justify-between"><div><h1 className="text-2xl font-black">Thông báo</h1><p className="mt-1 text-sm text-slate-500">{query.data?.meta?.unread || 0} thông báo chưa đọc</p></div><Button variant="secondary" size="sm" onClick={() => markAll.mutate()} loading={markAll.isPending}><CheckCheck className="h-4 w-4" /> Đọc tất cả</Button></div>
      {query.isLoading && <LoadingSkeleton count={4} />}
      <div className="surface divide-y divide-slate-100 overflow-hidden dark:divide-white/10">
        {query.data?.data.map((notification) => (
          <button key={notification.id} onClick={() => openNotification(notification)} className={`flex w-full items-start gap-3 p-4 text-left transition hover:bg-slate-50 dark:hover:bg-white/5 ${notification.readAt ? "" : "bg-brand-50/70 dark:bg-brand-500/10"}`}>
            <Avatar user={notification.actor || { fullName: "ConnectHub" }} />
            <div className="min-w-0 flex-1"><p className="text-sm leading-5">{notification.message}</p><p className="mt-1 text-xs font-medium text-brand-600">{relativeTime(notification.createdAt)}</p></div>
            {!notification.readAt && <span className="mt-3 h-2.5 w-2.5 rounded-full bg-brand-500" aria-label="Chưa đọc" />}
          </button>
        ))}
      </div>
      {query.data?.data.length === 0 && <EmptyState icon={Bell} title="Chưa có thông báo" description="Các tương tác mới sẽ xuất hiện ở đây." />}
    </div>
  );
}

