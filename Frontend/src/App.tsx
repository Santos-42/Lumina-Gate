import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'framer-motion';
import { AppShell } from '@/components/layout/AppShell';
import { BackToTopButton } from '@/components/ui/BackToTopButton';
import { TopProgressBar } from '@/components/ui/TopProgressBar';
import { LuminaGateLoader } from '@/components/ui/LuminaGateLoader';
import { PageFallbackSkeleton } from '@/components/ui/Skeletons';
import { QuickGoPalette } from '@/components/layout/QuickGoPalette';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { EASE_EDITORIAL, PAGE_TRANSITION } from '@/lib/motion';
import { pulseNavigationProgress } from '@/lib/progress';

const LandingPage = lazy(() => import('@/pages/LandingPage'));
const AuthPage = lazy(() => import('@/pages/AuthPage'));
const IntentStudioPage = lazy(() => import('@/pages/IntentStudioPage'));
const InboxPage = lazy(() => import('@/pages/InboxPage'));
const ObservabilitasPage = lazy(() => import('@/pages/ObservabilitasPage'));
const LedgerPage = lazy(() => import('@/pages/LedgerPage'));
const ConsentPage = lazy(() => import('@/pages/ConsentPage'));

const WORKSPACE_PREFIXES = [
  '/intent-studio',
  '/inbox',
  '/observabilitas',
  '/ledger',
  '/consent',
];

function getRouteGroupKey(pathname: string): string {
  if (pathname === '/') return 'landing';
  if (pathname === '/login' || pathname === '/register') return 'auth';
  if (WORKSPACE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return 'workspace';
  return 'landing';
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <LuminaGateLoader fullscreen label="Memverifikasi sesi ruang kerja..." />;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function WorkspaceLayout() {
  return (
    <ProtectedRoute>
      <AppShell>
        <Suspense fallback={<PageFallbackSkeleton />}>
          <Outlet />
        </Suspense>
      </AppShell>
    </ProtectedRoute>
  );
}

function AnimatedRoutes() {
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const routeKey = getRouteGroupKey(location.pathname);

  useEffect(() => {
    pulseNavigationProgress(240);
  }, [location.pathname]);

  const pageVariants = prefersReducedMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1, transition: { duration: 0.08 } },
        exit: { opacity: 0, transition: { duration: 0.06 } },
      }
    : {
        initial: { opacity: 0, y: 8, scale: 0.994 },
        animate: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: {
            duration: PAGE_TRANSITION.enterDuration,
            ease: EASE_EDITORIAL,
          },
        },
        exit: {
          opacity: 0,
          y: -4,
          scale: 0.996,
          transition: {
            duration: PAGE_TRANSITION.exitDuration,
            ease: EASE_EDITORIAL,
          },
        },
      };

  return (
    <AnimatePresence
      mode="wait"
      initial={false}
      onExitComplete={() => {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }}
    >
      <motion.div
        key={routeKey}
        variants={pageVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        className="min-h-screen"
      >
        <Suspense fallback={<LuminaGateLoader fullscreen label="Memuat halaman..." />}>
          <Routes location={location}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<AuthPage />} />
            <Route path="/register" element={<AuthPage />} />
            <Route element={<WorkspaceLayout />}>
              <Route path="/intent-studio" element={<IntentStudioPage />} />
              <Route path="/inbox" element={<InboxPage />} />
              <Route path="/observabilitas" element={<ObservabilitasPage />} />
              <Route path="/ledger" element={<LedgerPage />} />
              <Route path="/consent" element={<ConsentPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </motion.div>
    </AnimatePresence>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <TopProgressBar />
            <QuickGoPalette />
            <BackToTopButton />
            <AnimatedRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </MotionConfig>
  );
}
