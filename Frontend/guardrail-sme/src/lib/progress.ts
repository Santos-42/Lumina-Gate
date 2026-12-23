type Listener = (active: boolean) => void;

let activeRequests = 0;
let navTimer: number | null = null;
const listeners = new Set<Listener>();

function emit(): void {
  const isBusy = activeRequests > 0;
  listeners.forEach((fn) => fn(isBusy));
}

export function subscribeProgress(listener: Listener): () => void {
  listeners.add(listener);
  listener(activeRequests > 0);
  return () => {
    listeners.delete(listener);
  };
}

export function beginProgress(): void {
  activeRequests += 1;
  emit();
}

export function endProgress(): void {
  activeRequests = Math.max(0, activeRequests - 1);
  emit();
}

export function pulseNavigationProgress(durationMs = 260): void {
  if (navTimer !== null) {
    window.clearTimeout(navTimer);
  }
  beginProgress();
  navTimer = window.setTimeout(() => {
    navTimer = null;
    endProgress();
  }, durationMs);
}
