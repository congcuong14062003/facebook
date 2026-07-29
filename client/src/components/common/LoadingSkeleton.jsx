export default function LoadingSkeleton({ type = "post", count = 1 }) {
  if (type === "line") {
    return <div className="h-4 animate-pulse rounded-lg bg-slate-200 dark:bg-white/10" />;
  }
  return (
    <div className="space-y-4" aria-label="Đang tải">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="surface animate-pulse p-5">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-full bg-slate-200 dark:bg-white/10" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-36 rounded bg-slate-200 dark:bg-white/10" />
              <div className="h-3 w-24 rounded bg-slate-100 dark:bg-white/5" />
            </div>
          </div>
          <div className="mt-5 space-y-2">
            <div className="h-4 rounded bg-slate-100 dark:bg-white/5" />
            <div className="h-4 w-4/5 rounded bg-slate-100 dark:bg-white/5" />
          </div>
          <div className="mt-4 h-48 rounded-xl bg-slate-100 dark:bg-white/5" />
        </div>
      ))}
    </div>
  );
}

