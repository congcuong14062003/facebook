import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import Button from "../../components/common/Button";
import { useAuth } from "../../store/AuthContext";
import { useToast } from "../../store/ToastContext";
import { apiMessage } from "../../services/api";

export default function RegisterPage() {
  const { register: createAccount } = useAuth();
  const { show } = useToast();
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm();
  const password = watch("password");

  const submit = async ({ confirmPassword: _confirm, ...values }) => {
    try {
      const result = await createAccount(values);
      if (result.data.verificationToken) {
        sessionStorage.setItem("connecthub_verify_token", result.data.verificationToken);
      }
      show("Tài khoản đã được tạo!");
      navigate("/");
    } catch (error) {
      show(apiMessage(error, "Không thể đăng ký"), "error");
    }
  };

  return (
    <div className="surface p-6 sm:p-8">
      <p className="text-sm font-semibold text-brand-600">Bắt đầu kết nối</p>
      <h1 className="mt-1 text-2xl font-black">Tạo tài khoản mới</h1>
      <p className="mt-2 text-sm text-slate-500">Chỉ mất một phút để tham gia cộng đồng.</p>
      <form onSubmit={handleSubmit(submit)} className="mt-6 space-y-3.5">
        <label className="block"><span className="mb-1.5 block text-xs font-semibold">Họ và tên</span><input className="field" placeholder="Nguyễn Minh Anh" {...register("fullName", { required: "Hãy nhập họ tên", minLength: { value: 2, message: "Họ tên quá ngắn" } })} />{errors.fullName && <span className="mt-1 block text-xs text-red-500">{errors.fullName.message}</span>}</label>
        <label className="block"><span className="mb-1.5 block text-xs font-semibold">Email</span><input className="field" type="email" placeholder="ban@example.com" {...register("email", { required: "Hãy nhập email" })} />{errors.email && <span className="mt-1 block text-xs text-red-500">{errors.email.message}</span>}</label>
        <label className="block"><span className="mb-1.5 block text-xs font-semibold">Ngày sinh</span><input className="field" type="date" max={new Date().toISOString().slice(0, 10)} {...register("dateOfBirth", { required: "Hãy chọn ngày sinh" })} />{errors.dateOfBirth && <span className="mt-1 block text-xs text-red-500">{errors.dateOfBirth.message}</span>}</label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold">Mật khẩu</span>
          <span className="relative block"><input className="field pr-10" type={visible ? "text" : "password"} placeholder="Ít nhất 8 ký tự" {...register("password", { required: "Hãy nhập mật khẩu", pattern: { value: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/, message: "Cần 8 ký tự, chữ hoa, chữ thường và số" } })} /><button type="button" onClick={() => setVisible((value) => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-label="Hiện hoặc ẩn mật khẩu">{visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></span>
          {errors.password && <span className="mt-1 block text-xs text-red-500">{errors.password.message}</span>}
        </label>
        <label className="block"><span className="mb-1.5 block text-xs font-semibold">Nhập lại mật khẩu</span><input className="field" type="password" {...register("confirmPassword", { required: "Hãy nhập lại mật khẩu", validate: (value) => value === password || "Mật khẩu chưa khớp" })} />{errors.confirmPassword && <span className="mt-1 block text-xs text-red-500">{errors.confirmPassword.message}</span>}</label>
        <p className="text-[11px] leading-5 text-slate-500">Bằng việc đăng ký, bạn đồng ý với Điều khoản cộng đồng và Chính sách quyền riêng tư của ConnectHub.</p>
        <Button type="submit" size="lg" loading={isSubmitting} className="w-full">Tạo tài khoản</Button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500">Đã có tài khoản? <Link to="/login" className="font-bold text-brand-600 hover:underline">Đăng nhập</Link></p>
    </div>
  );
}

