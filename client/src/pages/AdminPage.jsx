import { useState } from "react";
import { Activity, FileWarning, MessageCircle, ShieldCheck, Users, UsersRound } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Avatar from "../components/common/Avatar";
import Button from "../components/common/Button";
import LoadingSkeleton from "../components/common/LoadingSkeleton";
import EmptyState from "../components/common/EmptyState";
import { api, apiMessage } from "../services/api";
import { useToast } from "../store/ToastContext";
import { relativeTime } from "../utils/format";

export default function AdminPage() {
  const { show } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("users");
  const dashboard = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: () => api.get("/admin/dashboard").then((response) => response.data.data),
  });
  const content = useQuery({
    queryKey: ["admin-content", tab],
    queryFn: () => api.get(tab === "users" ? "/admin/users?limit=50" : tab === "reports" ? "/admin/reports?limit=50" : "/admin/logs?limit=50").then((response) => response.data.data),
  });
  const mutation = useMutation({
    mutationFn: ({ method, url, data }) => api({ method, url, data }),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ["admin-content"] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      show(response.data.message);
    },
    onError: (error) => show(apiMessage(error), "error"),
  });
  const stats = dashboard.data ? [
    ["Người dùng", dashboard.data.users, Users, "text-brand-500"],
    ["Hoạt động 24h", dashboard.data.activeUsers, Activity, "text-emerald-500"],
    ["Bài viết", dashboard.data.posts, MessageCircle, "text-blue-500"],
    ["Báo cáo chờ", dashboard.data.pendingReports, FileWarning, "text-amber-500"],
    ["Nhóm", dashboard.data.groups, UsersRound, "text-fuchsia-500"],
  ] : [];
  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6"><p className="flex items-center gap-2 text-sm font-semibold text-brand-600"><ShieldCheck className="h-4 w-4" /> Trung tâm quản trị</p><h1 className="mt-1 text-2xl font-black">Tổng quan ConnectHub</h1></div>
      {dashboard.isLoading ? <LoadingSkeleton /> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{stats.map(([label, value, Icon, color]) => <div key={label} className="surface p-4"><Icon className={`h-5 w-5 ${color}`} /><p className="mt-3 text-2xl font-black">{value.toLocaleString("vi-VN")}</p><p className="text-xs text-slate-500">{label}</p></div>)}</div>}
      <div className="mt-6 flex gap-2 overflow-x-auto">{[["users", "Người dùng"], ["reports", "Báo cáo"], ["logs", "Nhật ký"]].map(([key, label]) => <button key={key} onClick={() => setTab(key)} className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === key ? "bg-brand-600 text-white" : "surface"}`}>{label}</button>)}</div>
      <section className="surface mt-4 overflow-hidden">
        {content.isLoading && <div className="p-5"><LoadingSkeleton count={2} /></div>}
        {tab === "users" && <div className="divide-y divide-slate-100 dark:divide-white/10">{content.data?.map((account) => <div key={account.id} className="flex flex-wrap items-center gap-3 p-4"><Avatar user={account} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{account.fullName}</p><p className="truncate text-xs text-slate-500">{account.email} · {account.role}</p></div><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${account.status === "ACTIVE" ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"}`}>{account.status}</span><Button size="sm" variant={account.status === "ACTIVE" ? "danger" : "secondary"} onClick={() => mutation.mutate({ method: "patch", url: `/admin/users/${account.id}/status`, data: { status: account.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE" } })}>{account.status === "ACTIVE" ? "Khóa" : "Mở khóa"}</Button></div>)}</div>}
        {tab === "reports" && <div className="divide-y divide-slate-100 dark:divide-white/10">{content.data?.map((report) => <div key={report.id} className="p-4"><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-bold">{report.reason}</p><p className="mt-1 text-xs text-slate-500">{report.reporter.fullName} · {report.targetType} · {relativeTime(report.createdAt)}</p></div><span className="rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700">{report.status}</span></div>{report.details && <p className="mt-3 text-sm text-slate-600">{report.details}</p>}<div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="ghost" onClick={() => mutation.mutate({ method: "patch", url: `/admin/reports/${report.id}`, data: { status: "DISMISSED", resolution: "Không phát hiện vi phạm", removeContent: false } })}>Bỏ qua</Button><Button size="sm" variant="danger" onClick={() => mutation.mutate({ method: "patch", url: `/admin/reports/${report.id}`, data: { status: "RESOLVED", resolution: "Đã gỡ nội dung vi phạm", removeContent: true } })}>Gỡ nội dung</Button></div></div>)}</div>}
        {tab === "logs" && <div className="divide-y divide-slate-100 dark:divide-white/10">{content.data?.map((log) => <div key={log.id} className="p-4"><p className="text-sm"><strong>{log.admin.fullName}</strong> · {log.action}</p><p className="mt-1 text-xs text-slate-500">{log.targetType} {log.targetId} · {relativeTime(log.createdAt)}</p></div>)}</div>}
        {content.data?.length === 0 && <div className="p-5"><EmptyState title="Không có dữ liệu" /></div>}
      </section>
    </div>
  );
}

