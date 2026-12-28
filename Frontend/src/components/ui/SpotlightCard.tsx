import { type ReactNode } from 'react';

interface SpotlightCardProps {
  children: ReactNode;
  as?: 'div' | 'section' | 'article';
  variant?: 'light' | 'dark';
  className?: string;
}

/**
 * Pointer-tracked ambient spotlight card using direct CSS custom property updates
 * (--mx, --my) so pointer movement triggers zero React re-renders.
 */
export function SpotlightCard({
  children,
  as = 'div',
  variant = 'light',
  className = '',
}: SpotlightCardProps) {
  function handlePointerMove(e: React.PointerEvent<HTMLElement>) {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${Math.round(e.clientX - rect.left)}px`);
    e.currentTarget.style.setProperty('--my', `${Math.round(e.clientY - rect.top)}px`);
  }

  const Tag = as;

  return (
    <Tag
      data-spotlight="true"
      onPointerMove={handlePointerMove}
      className={`group relative overflow-hidden ${className}`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-20 opacity-0 group-hover:opacity-100 transition-opacity duration-200 ${
          variant === 'dark' ? 'lg-spotlight-dark' : 'lg-spotlight-light'
        }`}
      />
      {children}
    </Tag>
  );
}
