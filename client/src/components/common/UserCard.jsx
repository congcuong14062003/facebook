import { Link } from "react-router-dom";
import Avatar from "./Avatar";
import Button from "./Button";

export default function UserCard({
  user,
  primaryLabel = "Kết bạn",
  secondaryLabel,
  onPrimary,
  onSecondary,
  loading,
  compact = false,
}) {
  return (
    <div className={`flex items-center gap-3 ${compact ? "py-2" : "surface p-4"}`}>
      <Link to={`/profile/${user.username}`}>
        <Avatar user={user} size={compact ? "sm" : "md"} showStatus />
      </Link>
      <div className="min-w-0 flex-1">
        <Link to={`/profile/${user.username}`} className="block truncate text-sm font-bold hover:text-brand-600">
          {user.fullName}
        </Link>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
          @{user.username}
          {user.mutualCount ? ` · ${user.mutualCount} bạn chung` : ""}
        </p>
      </div>
      {onPrimary && (
        <Button size="sm" variant={compact ? "secondary" : "primary"} loading={loading} onClick={onPrimary}>
          {primaryLabel}
        </Button>
      )}
      {secondaryLabel && onSecondary && (
        <Button size="sm" variant="ghost" onClick={onSecondary}>
          {secondaryLabel}
        </Button>
      )}
    </div>
  );
}

