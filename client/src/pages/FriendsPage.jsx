import { useState } from "react";
import { UserRoundPlus, UsersRound } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import UserCard from "../components/common/UserCard";
import LoadingSkeleton from "../components/common/LoadingSkeleton";
import EmptyState from "../components/common/EmptyState";
import { api, apiMessage } from "../services/api";
import { useToast } from "../store/ToastContext";

export default function FriendsPage() {
  const [tab, setTab] = useState("requests");
  const { show } = useToast();
  const queryClient = useQueryClient();
  const endpoints = {
    requests: "/friends/requests",
    suggestions: "/friends/suggestions?limit=30",
    friends: "/friends",
    sent: "/friends/sent",
  };
  const query = useQuery({
    queryKey: ["friends-page", tab],
    queryFn: () => api.get(endpoints[tab]).then((response) => response.data.data),
  });
  const mutation = useMutation({
    mutationFn: ({ method, url }) => api({ method, url }),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ["friends-page"] });
      queryClient.invalidateQueries({ queryKey: ["friends"] });
      show(response.data.message);
    },
    onError: (error) => show(apiMessage(error), "error"),
  });
  const tabs = [
    ["requests", "Lời mời nhận"],
    ["suggestions", "Gợi ý"],
    ["friends", "Bạn bè"],
    ["sent", "Đã gửi"],
  ];
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-5"><h1 className="text-2xl font-black">Bạn bè</h1><p className="mt-1 text-sm text-slate-500">Quản lý kết nối và khám phá những người bạn có thể biết.</p></div>
      <div className="mb-5 flex gap-2 overflow-x-auto">{tabs.map(([key, label]) => <button key={key} onClick={() => setTab(key)} className={`shrink-0 rounded-xl px-4 py-2.5 text-sm font-semibold ${tab === key ? "bg-brand-600 text-white" : "surface text-slate-600 dark:text-slate-300"}`}>{label}</button>)}</div>
      {query.isLoading && <LoadingSkeleton count={3} />}
      <div className="grid gap-3 md:grid-cols-2">
        {query.data?.map((item) => {
          const user = tab === "requests" ? item.requester : tab === "sent" ? item.addressee : item;
          if (tab === "requests") return <UserCard key={item.id} user={user} primaryLabel="Chấp nhận" secondaryLabel="Từ chối" loading={mutation.isPending} onPrimary={() => mutation.mutate({ method: "patch", url: `/friends/requests/${item.id}/accept` })} onSecondary={() => mutation.mutate({ method: "patch", url: `/friends/requests/${item.id}/reject` })} />;
          if (tab === "sent") return <UserCard key={item.id} user={user} primaryLabel="Hủy lời mời" onPrimary={() => mutation.mutate({ method: "delete", url: `/friends/${user.id}` })} />;
          if (tab === "friends") return <UserCard key={user.id} user={user} primaryLabel="Hủy kết bạn" onPrimary={() => mutation.mutate({ method: "delete", url: `/friends/${user.id}` })} />;
          return <UserCard key={user.id} user={user} primaryLabel="Kết bạn" onPrimary={() => mutation.mutate({ method: "post", url: `/friends/${user.id}` })} />;
        })}
      </div>
      {query.data?.length === 0 && <EmptyState icon={tab === "friends" ? UsersRound : UserRoundPlus} title={tab === "requests" ? "Không có lời mời mới" : "Chưa có dữ liệu"} description={tab === "suggestions" ? "Bạn đã kết nối với tất cả gợi ý hiện có." : "Danh sách này đang trống."} />}
    </div>
  );
}

