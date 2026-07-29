import { Outlet } from "react-router-dom";
import BrandLogo from "../components/common/BrandLogo";

export default function AuthLayout() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f7f7fc] dark:bg-[#12111a]">
      <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-brand-400/20 blur-3xl" />
      <div className="absolute -bottom-28 -right-24 h-96 w-96 rounded-full bg-aqua-400/20 blur-3xl" />
      <div className="relative mx-auto grid min-h-screen max-w-6xl items-center gap-12 px-5 py-10 lg:grid-cols-2">
        <section className="hidden lg:block">
          <BrandLogo />
          <h1 className="mt-10 max-w-lg text-5xl font-black leading-[1.08] tracking-tight text-slate-900 dark:text-white">
            Nơi mỗi kết nối mở ra một <span className="text-brand-600 dark:text-brand-400">câu chuyện mới.</span>
          </h1>
          <p className="mt-5 max-w-lg text-lg leading-8 text-slate-600 dark:text-slate-300">
            Chia sẻ khoảnh khắc, trò chuyện tức thì và cùng xây dựng những cộng đồng bạn thực sự quan tâm.
          </p>
          <div className="mt-10 grid max-w-lg grid-cols-3 gap-3">
            {[["10+", "Thành viên mẫu"], ["30+", "Bài viết"], ["Realtime", "Tin nhắn"]].map(([value, label]) => (
              <div key={label} className="surface p-4"><p className="font-black text-brand-600">{value}</p><p className="mt-1 text-xs text-slate-500">{label}</p></div>
            ))}
          </div>
        </section>
        <section className="mx-auto w-full max-w-md">
          <div className="mb-8 flex justify-center lg:hidden"><BrandLogo /></div>
          <Outlet />
        </section>
      </div>
    </main>
  );
}

