import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { EASE_EDITORIAL } from '@/lib/motion';

export type InlineFeedbackTone = 'ok' | 'warn' | 'error' | 'info';

export interface InlineFeedbackState {
  tone: InlineFeedbackTone;
  title: string;
  message: string;
  hint?: string;
}

interface InlineFeedbackProps {
  feedback: InlineFeedbackState | null;
  onDismiss?: () => void;
  className?: string;
}

const TONE_CLASSES: Record<InlineFeedbackTone, { box: string; icon: string }> = {
  ok: {
    box: 'border-l-[#0F6E56] bg-[#E6F4EF]/90 text-[#0A4A3A]',
    icon: 'text-[#0F6E56]',
  },
  warn: {
    box: 'border-l-[#B87924] bg-[#FAF3E6] text-[#78350F]',
    icon: 'text-[#B87924]',
  },
  error: {
    box: 'border-l-[#A61B2B] bg-[#FCE8EA] text-[#7A1320]',
    icon: 'text-[#A61B2B]',
  },
  info: {
    box: 'border-l-[#12263F] bg-[#EEF2F7] text-[#12263F]',
    icon: 'text-[#12263F]',
  },
};

function renderToneIcon(tone: InlineFeedbackTone, cls: string) {
  switch (tone) {
    case 'ok':
      return <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${cls}`} strokeWidth={1.75} aria-hidden="true" />;
    case 'warn':
      return <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${cls}`} strokeWidth={1.75} aria-hidden="true" />;
    case 'error':
      return <XCircle className={`w-4 h-4 shrink-0 mt-0.5 ${cls}`} strokeWidth={1.75} aria-hidden="true" />;
    default:
      return <Info className={`w-4 h-4 shrink-0 mt-0.5 ${cls}`} strokeWidth={1.75} aria-hidden="true" />;
  }
}

export function InlineFeedback({ feedback, onDismiss, className = '' }: InlineFeedbackProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence initial={false}>
      {feedback ? (
        <motion.div
          key={`${feedback.tone}:${feedback.title}:${feedback.message}`}
          data-inline-feedback="true"
          data-feedback-tone={feedback.tone}
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: EASE_EDITORIAL }}
          className={`rounded-xl border border-[#E4E0D7] border-l-[3px] px-3.5 py-2.5 flex items-start gap-2.5 ${TONE_CLASSES[feedback.tone].box} ${className}`}
        >
          {renderToneIcon(feedback.tone, TONE_CLASSES[feedback.tone].icon)}
          <div className="flex-1 min-w-0">
            <p className="font-label text-label-sm leading-snug">{feedback.title}</p>
            <p className="font-body text-body-sm opacity-90 mt-0.5 break-words leading-relaxed">
              {feedback.message}
            </p>
            {feedback.hint ? (
              <p className="font-mono text-[11px] opacity-80 mt-1 break-words">{feedback.hint}</p>
            ) : null}
          </div>
          {onDismiss ? (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Tutup pemberitahuan"
              className="min-h-[32px] min-w-[32px] -mr-1 -mt-0.5 inline-flex items-center justify-center rounded-lg opacity-75 hover:opacity-100 hover:bg-black/5 transition-opacity shrink-0"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          ) : null}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
