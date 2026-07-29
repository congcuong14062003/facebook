import { absoluteMediaUrl, avatarUrl, initials } from "../../utils/format";

const sizes = {
  xs: "h-7 w-7 text-[10px]",
  sm: "h-9 w-9 text-xs",
  md: "h-11 w-11 text-sm",
  lg: "h-16 w-16 text-lg",
  xl: "h-28 w-28 text-3xl",
};

export default function Avatar({ user, size = "md", showStatus = false, className = "" }) {
  const source = absoluteMediaUrl(avatarUrl(user));
  return (
    <span className={`relative inline-flex shrink-0 ${className}`}>
      <span
        className={`inline-flex items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-brand-500 to-aqua-400 font-bold text-white ring-2 ring-white dark:ring-[#1b1a24] ${sizes[size]}`}
        aria-label={`Ảnh đại diện của ${user?.fullName || "người dùng"}`}
      >
        {source ? (
          <img className="h-full w-full object-cover" src={source} alt="" />
        ) : (
          initials(user?.fullName)
        )}
      </span>
      {showStatus && (
        <span
          className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white dark:border-[#1b1a24] ${
            user?.isOnline ? "bg-emerald-500" : "bg-slate-400"
          }`}
          aria-label={user?.isOnline ? "Đang hoạt động" : "Không hoạt động"}
        />
      )}
    </span>
  );
}

