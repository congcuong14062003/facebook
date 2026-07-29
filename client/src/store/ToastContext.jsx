import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { CheckCircle2, CircleAlert, Info, X } from "lucide-react";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const remove = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback(
    (message, type = "success") => {
      const id = crypto.randomUUID();
      setToasts((current) => [...current, { id, message, type }]);
      window.setTimeout(() => remove(id), 3500);
    },
    [remove],
  );

  const value = useMemo(() => ({ show }), [show]);
  const Icon = { success: CheckCircle2, error: CircleAlert, info: Info };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed right-4 top-20 z-[100] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        {toasts.map((toast) => {
          const ToastIcon = Icon[toast.type] || Info;
          return (
            <div
              key={toast.id}
              className="surface flex animate-slide-up items-start gap-3 px-4 py-3 text-sm"
              role="status"
            >
              <ToastIcon
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  toast.type === "error" ? "text-red-500" : toast.type === "info" ? "text-brand-500" : "text-emerald-500"
                }`}
              />
              <span className="flex-1">{toast.message}</span>
              <button onClick={() => remove(toast.id)} aria-label="Đóng thông báo" className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

