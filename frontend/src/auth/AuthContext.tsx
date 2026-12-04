import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, endDemoOnExit, refreshSession, tokenStore, UNAUTHORIZED_EVENT } from "../api/client";
import type { User } from "../api/types";

interface AuthState {
  user: User | null;
  loading: boolean; // true while the silent login (refresh cookie) is checked
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  /** Start a new, empty demo session (independent of any login; ends with this tab). */
  startDemo: () => Promise<void>;
  logout: () => void;
  /** Re-load the profile (e.g. after the email was confirmed). */
  reloadUser: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // On start the access token (memory only) is gone: the refresh cookie, if the
  // user has a valid session, buys a new one ("silent login").
  useEffect(() => {
    if (!tokenStore.mayHaveSession()) {
      setLoading(false);
      return;
    }
    refreshSession()
      .then((ok) => (ok ? api.me().then(setUser) : undefined))
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, []);

  // Any 401 (expired token, deleted user) -> logged out everywhere.
  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const token = await api.login(email, password);
    tokenStore.set(token.access_token);
    setUser(await api.me());
  }, []);

  const startDemo = useCallback(async () => {
    const token = await api.startDemo();
    tokenStore.setDemo(token.access_token);
    setUser(await api.me());
  }, []);

  // Closing or reloading the tab ends a demo: its data is deleted at once.
  useEffect(() => {
    if (!user?.is_demo) return;
    window.addEventListener("pagehide", endDemoOnExit);
    return () => window.removeEventListener("pagehide", endDemoOnExit);
  }, [user]);

  const register = useCallback(async (name: string, email: string, password: string) => {
    await api.register(name, email, password);
    await login(email, password);
  }, [login]);

  const logout = useCallback(() => {
    // Revoke the session on the server (and clear the cookie). The UI logs out
    // immediately either way - a network error must not keep the user logged in.
    // A demo is deleted on the server; a normal login only ends its own session.
    if (tokenStore.isDemo()) void api.endDemo().catch(() => {});
    else void api.logout().catch(() => {});
    tokenStore.clear();
    setUser(null);
  }, []);

  const reloadUser = useCallback(async () => {
    if (tokenStore.get()) setUser(await api.me());
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, startDemo, logout, reloadUser }),
    [user, loading, login, register, startDemo, logout, reloadUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
