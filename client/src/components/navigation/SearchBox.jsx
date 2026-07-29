import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

export default function SearchBox({ compact = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const initial = location.pathname === "/search" ? new URLSearchParams(location.search).get("q") || "" : "";
  const [value, setValue] = useState(initial);

  useEffect(() => {
    if (location.pathname !== "/search") setValue("");
  }, [location.pathname]);

  const submit = (event) => {
    event.preventDefault();
    const q = value.trim();
    if (q) navigate(`/search?q=${encodeURIComponent(q)}`);
  };

  return (
    <form onSubmit={submit} className={`relative ${compact ? "w-full" : "w-full max-w-md"}`} role="search">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        className="w-full rounded-xl border border-transparent bg-slate-100 py-2.5 pl-10 pr-9 text-sm outline-none transition focus:border-brand-300 focus:bg-white focus:ring-4 focus:ring-brand-100 dark:bg-white/[.07] dark:focus:bg-white/10 dark:focus:ring-brand-900/50"
        placeholder="Tìm người, bài viết, nhóm..."
        aria-label="Tìm kiếm ConnectHub"
      />
      {value && (
        <button type="button" onClick={() => setValue("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-200 dark:hover:bg-white/10" aria-label="Xóa từ khóa">
          <X className="h-4 w-4" />
        </button>
      )}
    </form>
  );
}

