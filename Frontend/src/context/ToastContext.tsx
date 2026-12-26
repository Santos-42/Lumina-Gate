import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { EASE_EDITORIAL } from '@/lib/motion';

export type ToastTone = 'ok' | 'error' | 'warn' | 'info';

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextToastId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const prefersReducedMotion = useReducedMotion();
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, tone: ToastTone = 'ok') => {
      const id = nextToastId++;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 4500);
    },
    [dismiss]
  );

  const toneStyles: Record<ToastTone, string> = {
    ok: 'bg-obsidian text-on-obsidian border-secondary-container/40',
    error: 'bg-tier-3 text-on-tier-3 border-tier-3',
    warn: 'bg-tier-2 text-on-tier-2 border-tier-2',
    info: 'bg-primary text-on-primary border-primary',
  };

  function renderIcon(tone: ToastTone) {
    switch (tone) {
      case 'ok':
        return <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-secondary-container" aria-hidden="true" />;
      case 'error':
        return <XCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />;
      case 'warn':
        return <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />;
      default:
        return <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />;
    }
  }

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed top-20 right-5 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none"
      >
        <AnimatePresence initial={false}>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }}
              transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
              className={`pointer-events-auto rounded-xl border px-4 py-3 shadow-lg flex items-start gap-2.5 text-body-sm ${toneStyles[t.tone]}`}
            >
              {renderIcon(t.tone)}
              <div className="flex-1 min-w-0 break-words">{t.message}</div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Tutup notifikasi"
                className="opacity-80 hover:opacity-100 shrink-0 p-0.5 rounded"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast harus digunakan di dalam ToastProvider.');
  }
  return ctx;
}
