import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { TopProgressBar } from '@/components/ui/TopProgressBar';
import { LuminaGateLoader } from '@/components/ui/LuminaGateLoader';
import { QuickGoPalette } from '@/components/layout/QuickGoPalette';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { pulseNavigationProgress } from '@/lib/progress';

const LandingPage = lazy(() => import('@/pages/LandingPage'));
const AuthPage = lazy(() => import('@/pages/AuthPage'));
const IntentStudioPage = lazy(() => import('@/pages/IntentStudioPage'));
const InboxPage = lazy(() => import('@/pages/InboxPage'));
const ObservabilitasPage = lazy(() => import('@/pages/ObservabilitasPage'));
const LedgerPage = lazy(() => import('@/pages/LedgerPage'));
const ConsentPage = lazy(() => import('@/pages/ConsentPage'));

function RouteChangeListener() {
  const { pathname } = useLocation();
  useEffect(() => {
    pulseNavigationProgress(240);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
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

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <TopProgressBar />
            <RouteChangeListener />
            <QuickGoPalette />
            <Suspense fallback={<LuminaGateLoader fullscreen label="Memuat halaman..." />}>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<AuthPage />} />
                <Route path="/register" element={<AuthPage />} />
                <Route
                  path="/intent-studio"
                  element={
                    <ProtectedRoute>
                      <IntentStudioPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/inbox"
                  element={
                    <ProtectedRoute>
                      <InboxPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/observabilitas"
                  element={
                    <ProtectedRoute>
                      <ObservabilitasPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/ledger"
                  element={
                    <ProtectedRoute>
                      <LedgerPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/consent"
                  element={
                    <ProtectedRoute>
                      <ConsentPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </MotionConfig>
  );
}
