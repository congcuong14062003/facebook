import { useState } from "react";
import { Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import Button from "../../components/common/Button";
import { useAuth } from "../../store/AuthContext";
import { useToast } from "../../store/ToastContext";
import { apiMessage } from "../../services/api";

export default function LoginPage() {
  const { login } = useAuth();
  const { show } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm({
    defaultValues: { email: "", password: "" },
  });

  const submit = async (values) => {
    try {
      await login(values);
      show("Chào mừng bạn trở lại ConnectHub!");
      navigate(location.state?.from?.pathname || "/", { replace: true });
    } catch (error) {
      show(apiMessage(error, "Không thể đăng nhập"), "error");
    }
  };

  const useDemo = (admin = false) => {
    setValue("email", admin ? "admin@connecthub.vn" : "minhanh@connecthub.vn");
    setValue("password", "Demo@123");
  };

  return (
    <div className="surface p-6 sm:p-8">
      <p className="text-sm font-semibold text-brand-600">Chào mừng trở lại</p>
      <h1 className="mt-1 text-2xl font-black">Đăng nhập ConnectHub</h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Tiếp tục câu chuyện cùng những người bạn quan tâm.</p>
      <form onSubmit={handleSubmit(submit)} className="mt-7 space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold">Email</span>
          <span className="relative block">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="field pl-10" type="email" autoComplete="email" placeholder="ban@example.com" {...register("email", { required: "Hãy nhập email" })} />
          </span>
          {errors.email && <span className="mt-1 block text-xs text-red-500">{errors.email.message}</span>}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold">Mật khẩu</span>
          <span className="relative block">
            <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="field px-10" type={visible ? "text" : "password"} autoComplete="current-password" placeholder="••••••••" {...register("password", { required: "Hãy nhập mật khẩu" })} />
            <button type="button" onClick={() => setVisible((value) => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>
              {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </span>
          {errors.password && <span className="mt-1 block text-xs text-red-500">{errors.password.message}</span>}
        </label>
        <div className="flex justify-end"><Link to="/forgot-password" className="text-xs font-semibold text-brand-600 hover:underline">Quên mật khẩu?</Link></div>
        <Button type="submit" size="lg" loading={isSubmitting} className="w-full">Đăng nhập</Button>
      </form>
      <div className="my-5 flex items-center gap-3 text-[11px] text-slate-400"><span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />TÀI KHOẢN DEMO<span className="h-px flex-1 bg-slate-200 dark:bg-white/10" /></div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="sm" onClick={() => useDemo(false)}>Demo người dùng</Button>
        <Button variant="outline" size="sm" onClick={() => useDemo(true)}>Demo quản trị</Button>
      </div>
      <p className="mt-6 text-center text-sm text-slate-500">Chưa có tài khoản? <Link to="/register" className="font-bold text-brand-600 hover:underline">Đăng ký miễn phí</Link></p>
    </div>
  );
}

