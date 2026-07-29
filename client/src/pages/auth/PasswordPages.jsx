import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import Button from "../../components/common/Button";
import { api, apiMessage } from "../../services/api";
import { useToast } from "../../store/ToastContext";

export function ForgotPasswordPage() {
  const { show } = useToast();
  const [token, setToken] = useState("");
  const { register, handleSubmit, formState: { isSubmitting } } = useForm();
  const submit = async (values) => {
    try {
      const response = await api.post("/auth/forgot-password", values);
      setToken(response.data.data?.resetToken || "");
      show(response.data.message);
    } catch (error) {
      show(apiMessage(error), "error");
    }
  };
  return (
    <div className="surface p-7">
      <h1 className="text-2xl font-black">Khôi phục mật khẩu</h1>
      <p className="mt-2 text-sm text-slate-500">Nhập email để nhận mã đặt lại mật khẩu.</p>
      <form onSubmit={handleSubmit(submit)} className="mt-6 space-y-4">
        <input className="field" type="email" placeholder="ban@example.com" {...register("email", { required: true })} />
        <Button type="submit" className="w-full" loading={isSubmitting}>Tạo yêu cầu</Button>
      </form>
      {token && <div className="mt-5 rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">Môi trường phát triển: <Link className="font-bold underline" to={`/reset-password?token=${token}`}>mở trang đặt lại mật khẩu</Link>.</div>}
      <Link to="/login" className="mt-5 block text-center text-sm font-semibold text-brand-600">Quay lại đăng nhập</Link>
    </div>
  );
}

export function ResetPasswordPage() {
  const { show } = useToast();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const { register, handleSubmit, watch, formState: { isSubmitting } } = useForm({ defaultValues: { token: search.get("token") || "" } });
  const password = watch("password");
  const submit = async ({ confirmPassword: _confirm, ...values }) => {
    try {
      await api.post("/auth/reset-password", values);
      show("Đã đặt lại mật khẩu");
      navigate("/login");
    } catch (error) {
      show(apiMessage(error), "error");
    }
  };
  return (
    <div className="surface p-7">
      <h1 className="text-2xl font-black">Đặt mật khẩu mới</h1>
      <form onSubmit={handleSubmit(submit)} className="mt-6 space-y-4">
        <label className="block"><span className="mb-1 block text-xs font-semibold">Mã đặt lại</span><input className="field" {...register("token", { required: true })} /></label>
        <label className="block"><span className="mb-1 block text-xs font-semibold">Mật khẩu mới</span><input className="field" type="password" {...register("password", { required: true, pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/ })} /></label>
        <label className="block"><span className="mb-1 block text-xs font-semibold">Nhập lại mật khẩu</span><input className="field" type="password" {...register("confirmPassword", { validate: (value) => value === password })} /></label>
        <Button type="submit" className="w-full" loading={isSubmitting}>Lưu mật khẩu</Button>
      </form>
    </div>
  );
}

export function VerifyEmailPage() {
  const { show } = useToast();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [token, setToken] = useState(search.get("token") || sessionStorage.getItem("connecthub_verify_token") || "");
  const verify = async () => {
    setLoading(true);
    try {
      await api.post("/auth/verify-email", { token });
      sessionStorage.removeItem("connecthub_verify_token");
      show("Email đã được xác thực");
      navigate("/");
    } catch (error) {
      show(apiMessage(error), "error");
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="surface p-7">
      <h1 className="text-2xl font-black">Xác thực email</h1>
      <p className="mt-2 text-sm text-slate-500">Nhập mã đã nhận qua email để hoàn tất xác thực.</p>
      <input className="field mt-6" value={token} onChange={(event) => setToken(event.target.value)} placeholder="Mã xác thực" />
      <Button className="mt-4 w-full" onClick={verify} loading={loading} disabled={!token}>Xác thực</Button>
    </div>
  );
}

