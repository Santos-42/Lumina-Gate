import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  body: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  inputLabel?: string;
  inputPlaceholder?: string;
  defaultValue?: string;
  inputRequired?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (value: string) => void | Promise<void>;
}

export function ConfirmModal({
  open,
  title,
  body,
  confirmText = 'Konfirmasi',
  cancelText = 'Batal',
  danger = false,
  inputLabel,
  inputPlaceholder,
  defaultValue = '',
  inputRequired = false,
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  const [value, setValue] = useState(defaultValue);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const confirmRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (open) {
      setValue(defaultValue);
      setError('');
      window.setTimeout(() => {
        if (inputLabel && inputRef.current) {
          inputRef.current.focus();
        } else {
          confirmRef.current?.focus();
        }
      }, 40);
    }
  }, [open, defaultValue, inputLabel]);

  useEffect(() => {
    if (!open) {
      window.dispatchEvent(new CustomEvent('lumina:lenis-resume'));
      return;
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onCancel]);

  function handleConfirm() {
    const trimmed = value.trim();
    if (inputLabel && inputRequired && !trimmed) {
      setError('Kolom ini wajib diisi sebelum melanjutkan.');
      inputRef.current?.focus();
      return;
    }
    setError('');
    void onConfirm(trimmed);
  }

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gr-modal-title"
          data-lenis-prevent
          data-lenis-overlay-lock="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) onCancel();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-obsidian/65"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.12, ease: [0.23, 1, 0.32, 1] }}
            className="w-full max-w-md bg-surface-container-lowest border border-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
          >
            <div className="flex items-start justify-between gap-gutter-sm">
              <div>
                <h2 id="gr-modal-title" className="font-headline text-title-lg text-on-surface">
                  {title}
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">{body}</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onCancel}
                aria-label="Tutup dialog"
                className="text-on-surface-variant hover:text-on-surface p-1 rounded"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {inputLabel ? (
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">{inputLabel}</span>
                <textarea
                  ref={inputRef}
                  rows={3}
                  value={value}
                  onChange={(e) => {
                    setValue(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder={inputPlaceholder}
                  disabled={busy}
                  className="w-full px-3 py-2 rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                />
                {error ? (
                  <span className="font-body text-body-sm text-tier-3" role="alert">
                    {error}
                  </span>
                ) : null}
              </label>
            ) : null}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">
              <button
                type="button"
                disabled={busy}
                onClick={onCancel}
                className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md hover:bg-surface-container transition-colors duration-state-change"
              >
                {cancelText}
              </button>
              <button
                ref={confirmRef}
                type="button"
                disabled={busy}
                onClick={handleConfirm}
                className={`min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg font-label text-label-md transition-colors duration-state-change ${
                  danger
                    ? 'bg-tier-3 text-on-tier-3 hover:bg-error'
                    : 'bg-cobalt-bright text-on-cobalt-bright hover:bg-primary'
                }`}
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
                <span>{confirmText}</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
