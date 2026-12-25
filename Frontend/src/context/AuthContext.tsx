import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { PublicSummary, RuntimeMode, SessionUser, UserRole } from '@shared/policy-engine/types';
import { api, ApiError } from '@/lib/api';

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

  const loginWithCredentials = useCallback(
    async (email: string, password: string): Promise<SessionUser> => {
      const res = await api.login({ email, password });
      setUser(res.user);
      setRuntimeMode(res.runtimeMode);
      await refreshSummary();
      return res.user;
    },
    [refreshSummary]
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
      return res.user;
    },
    [refreshSummary]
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
      return { user: res.user, message: res.message };
    },
    [refreshSummary]
  );

  const loginDemo = useCallback(
    async (role: UserRole): Promise<SessionUser> => {
      const res = await api.login({ demoRole: role });
      setUser(res.user);
      setRuntimeMode(res.runtimeMode);
      await refreshSummary();
      return res.user;
    },
    [refreshSummary]
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await api.logout();
    } finally {
      setUser(null);
      await refreshSummary();
    }
  }, [refreshSummary]);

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
