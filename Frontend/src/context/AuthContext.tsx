import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { PublicSummary, RuntimeMode, SessionUser, UserRole } from '@shared/policy-engine/types';
import { api, ApiError, AUTH_RESYNC_EVENT } from '@/lib/api';

const AUTH_SYNC_CHANNEL = 'lumina-auth-sync';
const AUTH_SYNC_STORAGE_KEY = 'lumina_auth_sync_ts';

interface AuthContextValue {
  user: SessionUser | null;
  runtimeMode: RuntimeMode;
  loading: boolean;
  summary: PublicSummary | null;
  refreshSession: () => Promise<void>;
  refreshSummary: () => Promise<PublicSummary | null>;
  loginWithCredentials: (email: string, password: string) => Promise<SessionUser>;
  registerAccount: (payload: {
    name: string;
    storeName: string;
    email: string;
    role: UserRole;
    password: string;
  }) => Promise<SessionUser>;
  loginWithOAuth: (payload: {
    provider: 'google' | 'microsoft' | 'github';
    email: string;
    name: string;
    storeName?: string;
    role?: UserRole;
  }) => Promise<{ user: SessionUser; message: string }>;
  loginDemo: (role: UserRole) => Promise<SessionUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [runtimeMode, setRuntimeMode] = useState<RuntimeMode>('mock-edge');
  const [summary, setSummary] = useState<PublicSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const lastFocusSyncRef = useRef<number>(0);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const broadcastAuthChange = useCallback(() => {
    const now = Date.now();
    try {
      channelRef.current?.postMessage({ type: 'auth-changed', at: now });
    } catch {
      // abaikan jika BroadcastChannel tidak aktif
    }
    try {
      window.localStorage.setItem(AUTH_SYNC_STORAGE_KEY, String(now));
    } catch {
      // abaikan error penyimpanan lokal
    }
  }, []);

  const refreshSummary = useCallback(async (): Promise<PublicSummary | null> => {
    try {
      const res = await api.getPublicSummary();
      setSummary(res.summary);
      setRuntimeMode(res.summary.runtimeMode);
      return res.summary;
    } catch {
      return null;
    }
  }, []);

  const refreshSession = useCallback(async (): Promise<void> => {
    try {
      const [sess] = await Promise.all([
        api.getSession(),
        refreshSummary(),
      ]);
      setUser(sess.authenticated ? sess.user : null);
      setRuntimeMode(sess.runtimeMode);
    } catch (err) {
      // Hanya bersihkan sesi bila server tegas mengembalikan 401 (hindari logout palsu saat error jaringan)
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, [refreshSummary]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    const syncDebounced = (force = false) => {
      const now = Date.now();
      if (!force && now - lastFocusSyncRef.current < 500) return;
      lastFocusSyncRef.current = now;
      void refreshSession();
    };

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const ch = new BroadcastChannel(AUTH_SYNC_CHANNEL);
        channelRef.current = ch;
        ch.onmessage = () => {
          syncDebounced(true);
        };
      } catch {
        channelRef.current = null;
      }
    }

    function handleStorage(e: StorageEvent) {
      if (e.key === AUTH_SYNC_STORAGE_KEY) {
        syncDebounced(true);
      }
    }

    function handleFocus() {
      syncDebounced(false);
    }

    function handleVisibility() {
      if (!document.hidden) {
        syncDebounced(false);
      }
    }

    function handleAuthResync() {
      syncDebounced(true);
    }

    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener(AUTH_RESYNC_EVENT, handleAuthResync);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener(AUTH_RESYNC_EVENT, handleAuthResync);
      if (channelRef.current) {
        channelRef.current.close();
        channelRef.current = null;
      }
    };
  }, [refreshSession]);

  const loginWithCredentials = useCallback(
    async (email: string, password: string): Promise<SessionUser> => {
      const res = await api.login({ email, password });
      setUser(res.user);
      setRuntimeMode(res.runtimeMode);
      await refreshSummary();
      broadcastAuthChange();
      return res.user;
    },
    [broadcastAuthChange, refreshSummary]
  );

  const registerAccount = useCallback(
    async (payload: {
      name: string;
      storeName: string;
      email: string;
      role: UserRole;
      password: string;
    }): Promise<SessionUser> => {
      const res = await api.register(payload);
      setUser(res.user);
      setRuntimeMode(res.runtimeMode);
      await refreshSummary();
      broadcastAuthChange();
      return res.user;
    },
    [broadcastAuthChange, refreshSummary]
  );

  const loginWithOAuth = useCallback(
    async (payload: {
      provider: 'google' | 'microsoft' | 'github';
      email: string;
      name: string;
      storeName?: string;
      role?: UserRole;
    }): Promise<{ user: SessionUser; message: string }> => {
      const res = await api.oauthLogin(payload);
      setUser(res.user);
      setRuntimeMode(res.runtimeMode);
      await refreshSummary();
      broadcastAuthChange();
      return { user: res.user, message: res.message };
    },
    [broadcastAuthChange, refreshSummary]
  );

  const loginDemo = useCallback(
    async (role: UserRole): Promise<SessionUser> => {
      const res = await api.login({ demoRole: role });
      setUser(res.user);
      setRuntimeMode(res.runtimeMode);
      await refreshSummary();
      broadcastAuthChange();
      return res.user;
    },
    [broadcastAuthChange, refreshSummary]
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await api.logout();
    } finally {
      setUser(null);
      await refreshSummary();
      broadcastAuthChange();
    }
  }, [broadcastAuthChange, refreshSummary]);

  return (
    <AuthContext.Provider
      value={{
        user,
        runtimeMode,
        loading,
        summary,
        refreshSession,
        refreshSummary,
        loginWithCredentials,
        registerAccount,
        loginWithOAuth,
        loginDemo,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}
