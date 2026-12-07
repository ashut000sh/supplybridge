import { createContext, useCallback, useContext, useState } from 'react';
import { LuCircleCheck, LuCircleAlert, LuX } from 'react-icons/lu';

const ToastCtx = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const dismiss = (id) => setToasts((t) => t.filter((x) => x.id !== id));
  const push = useCallback((message, type = 'success') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => dismiss(id), 4200);
  }, []);
  const toast = useCallback((m) => push(m, 'success'), [push]);
  toast.error = (m) => push(m, 'error');
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div className="fixed bottom-5 right-5 z-[100] flex w-[22rem] max-w-[calc(100vw-2.5rem)] flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} role="status"
            className="animate-slide-up flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 pr-3 shadow-xl shadow-slate-900/10">
            {t.type === 'error'
              ? <LuCircleAlert className="mt-0.5 size-5 shrink-0 text-rose-500" />
              : <LuCircleCheck className="mt-0.5 size-5 shrink-0 text-emerald-500" />}
            <p className="flex-1 text-sm text-slate-700">{t.message}</p>
            <button onClick={() => dismiss(t.id)} className="text-slate-400 hover:text-slate-600" aria-label="Dismiss"><LuX /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
