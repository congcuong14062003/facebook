import { Link } from "react-router-dom";

export default function BrandLogo({ compact = false, light = false }) {
  return (
    <Link to="/" className="inline-flex items-center gap-2 rounded-xl" aria-label="ConnectHub - Trang chủ">
      <span
        className={`grid h-10 w-10 place-items-center rounded-[14px] bg-gradient-to-br from-brand-500 via-brand-600 to-aqua-400 text-lg font-black text-white shadow-glow`}
      >
        C
      </span>
      {!compact && (
        <span className={`text-xl font-black tracking-tight ${light ? "text-white" : "text-slate-900 dark:text-white"}`}>
          Connect<span className="text-brand-600 dark:text-brand-400">Hub</span>
        </span>
      )}
    </Link>
  );
}

