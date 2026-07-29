import { useState } from "react";
import { KeyRound, MailCheck, ShieldAlert, UserRoundCog } from "lucide-react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Button from "../components/common/Button";
import ConfirmDialog from "../components/common/ConfirmDialog";
import Avatar from "../components/common/Avatar";
import { api, apiMessage } from "../services/api";
import { useAuth } from "../store/AuthContext";
import { useToast } from "../store/ToastContext";

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const { show } = useToast();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState(null);
  const [verifyToken, setVerifyToken] = useState(sessionStorage.getItem("connecthub_verify_token") || "");
  const passwordForm = useForm();
  const blocks = useQuery({
    queryKey: ["blocked-users"],
    queryFn: () => api.get("/users/me/blocks").then((response) => response.data.data),
  });
  const unblock = useMutation({
    mutationFn: (id) => api.delete(`/users/${id}/block`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["blocked-users"] });
      show("Đã bỏ chặn người dùng");
    },
    onError: (error) => show(apiMessage(error), "error"),
  });
  const changePassword = async (values) => {
    try {
      await api.post("/auth/change-password", values);
      show("Đã đổi mật khẩu. Bạn sẽ được đăng xuất.");
      await logout();
    } catch (error) {
      show(apiMessage(error), "error");
    }
  };
  const verify = async () => {
    try {
      await api.post("/auth/verify-email", { token: verifyToken });
      sessionStorage.removeItem("connecthub_verify_token");
      show("Đã xác thực email");
    } catch (error) {
      show(apiMessage(error), "error");
    }
  };
  const accountAction = async () => {
    try {
      await api.patch("/users/me/status", { action: confirm });
      show(confirm === "DELETE" ? "Tài khoản đã được xóa" : "Tài khoản đã được khóa tạm thời");
      await logout();
    } catch (error) {
      show(apiMessage(error), "error");
    }
  };
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-black">Cài đặt tài khoản</h1>
      <div className="mt-5 space-y-4">
        <section className="surface p-6"><h2 className="flex items-center gap-2 font-black"><UserRoundCog className="h-5 w-5 text-brand-500" /> Tài khoản</h2><dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2"><div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5"><dt className="text-xs text-slate-500">Email</dt><dd className="mt-1 font-semibold">{user.email}</dd></div><div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5"><dt className="text-xs text-slate-500">Vai trò</dt><dd className="mt-1 font-semibold">{user.role}</dd></div></dl></section>
        {!user.emailVerifiedAt && <section className="surface p-6"><h2 className="flex items-center gap-2 font-black"><MailCheck className="h-5 w-5 text-brand-500" /> Xác thực email</h2><div className="mt-4 flex gap-2"><input className="field flex-1" value={verifyToken} onChange={(event) => setVerifyToken(event.target.value)} placeholder="Mã xác thực" /><Button disabled={!verifyToken} onClick={verify}>Xác thực</Button></div></section>}
        <section className="surface p-6"><h2 className="flex items-center gap-2 font-black"><KeyRound className="h-5 w-5 text-brand-500" /> Đổi mật khẩu</h2><form onSubmit={passwordForm.handleSubmit(changePassword)} className="mt-4 grid gap-3 sm:grid-cols-2"><label><span className="mb-1 block text-xs font-semibold">Mật khẩu hiện tại</span><input className="field" type="password" {...passwordForm.register("currentPassword", { required: true })} /></label><label><span className="mb-1 block text-xs font-semibold">Mật khẩu mới</span><input className="field" type="password" {...passwordForm.register("newPassword", { required: true, pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/ })} /></label><div className="sm:col-span-2"><Button type="submit" loading={passwordForm.formState.isSubmitting}>Đổi mật khẩu</Button></div></form></section>
        <section className="surface p-6"><h2 className="font-black">Người dùng đã chặn</h2><div className="mt-4 space-y-2">{blocks.data?.map((record) => <div key={record.id} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 dark:bg-white/5"><Avatar user={record.blocked} size="sm" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{record.blocked.fullName}</p><p className="text-xs text-slate-500">@{record.blocked.username}</p></div><Button size="sm" variant="outline" onClick={() => unblock.mutate(record.blockedId)}>Bỏ chặn</Button></div>)}{blocks.data?.length === 0 && <p className="text-sm text-slate-500">Bạn chưa chặn người dùng nào.</p>}</div></section>
        <section className="surface border-red-200 p-6 dark:border-red-500/20"><h2 className="flex items-center gap-2 font-black text-red-600"><ShieldAlert className="h-5 w-5" /> Vùng nguy hiểm</h2><p className="mt-2 text-sm text-slate-500">Khóa tạm thời có thể được mở lại bởi quản trị viên. Xóa tài khoản sẽ ẩn danh dữ liệu cá nhân.</p><div className="mt-4 flex flex-wrap gap-2"><Button variant="outline" onClick={() => setConfirm("DEACTIVATE")}>Khóa tạm thời</Button><Button variant="danger" onClick={() => setConfirm("DELETE")}>Xóa tài khoản</Button></div></section>
      </div>
      <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} onConfirm={accountAction} title={confirm === "DELETE" ? "Xóa tài khoản?" : "Khóa tài khoản?"} description={confirm === "DELETE" ? "Thông tin cá nhân sẽ bị ẩn danh và bạn sẽ đăng xuất ngay." : "Bạn sẽ đăng xuất và không thể sử dụng tài khoản cho đến khi được mở lại."} confirmLabel={confirm === "DELETE" ? "Xóa tài khoản" : "Khóa tài khoản"} />
    </div>
  );
}
