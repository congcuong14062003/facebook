import { Inbox } from "lucide-react";

export default function EmptyState({
  title = "Chưa có nội dung",
  description = "Nội dung sẽ xuất hiện tại đây khi có dữ liệu.",
  icon: Icon = Inbox,
  action,
}) {
  return (
    <div className="surface flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-4 rounded-2xl bg-brand-50 p-4 text-brand-500 dark:bg-brand-500/10">
        <Icon className="h-8 w-8" />
      </div>
      <h3 className="font-bold text-slate-800 dark:text-slate-100">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

