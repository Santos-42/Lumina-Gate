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
const TOAST_DURATION_MS = 4500;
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
      // Cap active cross-area toasts to 2 items.
      setToasts((prev) => [...prev.slice(-1), { id, message, tone }]);
      window.setTimeout(() => {
        dismiss(id);
      }, TOAST_DURATION_MS);
    },
    [dismiss]
  );

  const toneStyles: Record<ToastTone, string> = {
    ok: 'bg-[#112250] text-[#F5F0E9] border-[#1B6B50]/65',
    error: 'bg-[#992634] text-white border-[#992634]',
    warn: 'bg-[#6E4B15] text-[#F5F0E9] border-[#E0C58F]/65',
    info: 'bg-[#182C61] text-[#F5F0E9] border-[#3C5070]',
  };

  function renderIcon(tone: ToastTone) {
    switch (tone) {
      case 'ok':
        return <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#4ADE80]" aria-hidden="true" />;
      case 'error':
        return <XCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />;
      case 'warn':
        return <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#E0C58F]" aria-hidden="true" />;
      default:
        return <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#E0C58F]" aria-hidden="true" />;
    }
  }

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-20 sm:bottom-5 left-4 right-4 sm:left-auto sm:right-20 sm:w-[380px] z-50 flex flex-col gap-2 pointer-events-none"
      >
        <AnimatePresence initial={false}>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
              className={`pointer-events-auto relative overflow-hidden rounded-xl border px-4 py-3 shadow-[0_16px_40px_-14px_rgba(14,17,23,0.45)] flex items-start gap-2.5 text-body-sm ${toneStyles[t.tone]}`}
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
              {!prefersReducedMotion ? (
                <motion.span
                  aria-hidden="true"
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: TOAST_DURATION_MS / 1000, ease: 'linear' }}
                  className="absolute bottom-0 inset-x-0 h-[2px] origin-left bg-[#E0C58F]/90"
                />
              ) : null}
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
