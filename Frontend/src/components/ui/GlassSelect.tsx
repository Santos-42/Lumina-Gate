import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import { EASE_SNAPPY } from '@/lib/motion';

export interface GlassSelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface GlassSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: GlassSelectOption[];
  ariaLabel: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
  align?: 'left' | 'right';
}

export function GlassSelect({
  value,
  onChange,
  options,
  ariaLabel,
  id,
  disabled = false,
  className = '',
  placeholder = 'Pilih opsi',
  align = 'left',
}: GlassSelectProps) {
  const prefersReducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const listId = useId();

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;

  useEffect(() => {
    if (!open) {
      window.dispatchEvent(new CustomEvent('lumina:lenis-resume'));
      return;
    }
    function handleOutsideClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleOutsideWheel(e: WheelEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('wheel', handleOutsideWheel, { passive: true });
    document.addEventListener('keydown', handleEscape, true);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('wheel', handleOutsideWheel);
      document.removeEventListener('keydown', handleEscape, true);
    };
  }, [open]);

  function openMenu() {
    if (disabled) return;
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  }

  function selectAt(idx: number) {
    const opt = options[idx];
    if (!opt) return;
    onChange(opt.value);
    setOpen(false);
    buttonRef.current?.focus();
  }

  function handleTriggerKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % Math.max(1, options.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + options.length) % Math.max(1, options.length));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(Math.max(0, options.length - 1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      selectAt(activeIndex);
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={`w-full min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border text-left font-body text-body-sm transition-colors duration-state-change ease-state-change focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 focus-visible:ring-offset-1 ${
          disabled
            ? 'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed'
            : open
              ? 'border-[#2563EB]/60 bg-white text-[#0F172A] ring-2 ring-[#2563EB]/15'
              : 'border-slate-200 bg-white text-[#0F172A] hover:border-slate-300'
        }`}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-slate-500 transition-transform duration-state-change ${
            open ? 'rotate-180 text-primary' : ''
          }`}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {open ? (
          <motion.ul
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            data-lenis-overlay-lock="true"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -3, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -3, scale: 0.99 }}
            transition={{ duration: 0.11, ease: EASE_SNAPPY }}
            className={`absolute z-50 mt-1.5 min-w-[210px] w-full max-h-64 overflow-y-auto overscroll-contain lg-scroll-thin rounded-xl border border-slate-200 bg-white/95 backdrop-blur-2xl p-1 shadow-[0_20px_48px_-16px_rgba(15,23,42,0.22)] ${
              align === 'right' ? 'right-0' : 'left-0'
            }`}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === activeIndex;
              return (
                <li key={opt.value} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectAt(idx)}
                    className={`w-full min-h-[40px] sm:min-h-[36px] px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-left transition-colors duration-100 ${
                      isSelected
                        ? 'bg-[#1D4ED8] text-white'
                        : isHighlighted
                          ? 'bg-slate-100 text-[#0F172A]'
                          : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="block font-label text-label-sm truncate">{opt.label}</span>
                      {opt.hint ? (
                        <span
                          className={`block font-mono text-[10px] truncate ${
                            isSelected ? 'text-slate-300' : 'text-slate-400'
                          }`}
                        >
                          {opt.hint}
                        </span>
                      ) : null}
                    </div>
                    {isSelected ? (
                      <Check className="w-3.5 h-3.5 shrink-0 text-secondary-container" aria-hidden="true" />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
