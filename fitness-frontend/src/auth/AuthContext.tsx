import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { onUnauthorized, tokenStore } from '../api/client';
import { authApi } from '../api/endpoints';
import type { AuthResponse, Role, User } from '../api/types';

interface AuthState {
  user: User | null;
  /** true while the stored token is being validated on startup */
  initializing: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (body: Parameters<typeof authApi.register>[0]) => Promise<User>;
  logout: (reason?: 'expired') => void;
  sessionExpired: boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export const homeFor = (role: Role) => (role === 'admin' ? '/admin' : role === 'trainer' ? '/trainer' : '/client');

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [initializing, setInitializing] = useState(() => !!tokenStore.get());
  const [sessionExpired, setSessionExpired] = useState(false);

  const logout = useCallback(
    (reason?: 'expired') => {
      tokenStore.clear();
      setUser(null);
      setSessionExpired(reason === 'expired');
      qc.clear();
    },
    [qc],
  );

  useEffect(() => {
    onUnauthorized(() => logout('expired'));
  }, [logout]);

  useEffect(() => {
    if (!tokenStore.get()) return;
    authApi
      .me()
      .then(setUser)
      .catch(() => {
        tokenStore.clear();
        setUser(null);
      })
      .finally(() => setInitializing(false));
  }, []);

  const accept = useCallback((res: AuthResponse) => {
    tokenStore.set(res.access_token);
    setSessionExpired(false);
    setUser(res.user);
    return res.user;
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      initializing,
      sessionExpired,
      logout,
      login: (email, password) => authApi.login(email, password).then(accept),
      register: (body) => authApi.register(body).then(accept),
    }),
    [user, initializing, sessionExpired, logout, accept],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/** Convenience: the logged-in user (only use inside role-protected routes). */
export function useUser(): User {
  const { user } = useAuth();
  if (!user) throw new Error('No user');
  return user;
}
