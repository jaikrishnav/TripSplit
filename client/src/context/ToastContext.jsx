// context/ToastContext.jsx
// Lightweight toast notifications. Each toast auto-dismisses after ~4 seconds.

import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

const TOAST_STYLES = {
  success: { icon: CheckCircle2, iconClass: 'text-accent-600', role: 'status' },
  error: { icon: AlertCircle, iconClass: 'text-danger-600', role: 'alert' },
  info: { icon: Info, iconClass: 'text-brand-600', role: 'status' },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextIdRef = useRef(1);

  const dismiss = useCallback((id) => {
    setToasts((previous) => previous.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback(
    (type, message) => {
      const id = nextIdRef.current;
      nextIdRef.current += 1;
      // Keep at most 3 visible so the screen stays calm.
      setToasts((previous) => [...previous.slice(-2), { id, type, message }]);
      window.setTimeout(() => dismiss(id), 4200);
    },
    [dismiss],
  );

  const toast = useMemo(
    () => ({
      success: (message) => push('success', message),
      error: (message) => push('error', message),
      info: (message) => push('info', message),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 top-4 z-[140] flex flex-col items-end gap-2 sm:left-auto sm:right-6 sm:max-w-sm">
        {toasts.map((item) => {
          const style = TOAST_STYLES[item.type] || TOAST_STYLES.info;
          const Icon = style.icon;
          return (
            <div
              key={item.id}
              role={style.role}
              className="pointer-events-auto flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-lift animate-toast-in"
            >
              <Icon size={19} className={`mt-0.5 shrink-0 ${style.iconClass}`} aria-hidden="true" />
              <p className="flex-1 text-sm font-medium leading-5 text-navy">{item.message}</p>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="-mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-navy"
                aria-label="Dismiss notification"
              >
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside ToastProvider');
  return context;
}
