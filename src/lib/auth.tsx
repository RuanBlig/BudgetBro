import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, setUnauthorizedHandler, tokenStore } from './api';
import { forgetDataKey, loadDataKey } from './crypto';
import type { PublicUser } from './types';

interface AuthCtx {
  user: PublicUser | null;
  loading: boolean;
  setSession: (token: string, user: PublicUser) => void;
  setUser: (u: PublicUser) => void;
  signOut: () => void;
}

const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [loading, setLoading] = useState(true);

  const signOut = useCallback(() => { tokenStore.clear(); forgetDataKey(); setUser(null); }, []);

  useEffect(() => {
    setUnauthorizedHandler(signOut);
    (async () => {
      // A session is only usable with both the login token and this device's copy of the data key.
      if (!tokenStore.get() || !(await loadDataKey())) { signOut(); return; }
      try { setUser((await api<{ user: PublicUser }>('/api/auth/me')).user); } catch { signOut(); }
    })().finally(() => setLoading(false));
  }, [signOut]);

  const setSession = (token: string, u: PublicUser) => { tokenStore.set(token); setUser(u); };

  return <Ctx.Provider value={{ user, loading, setSession, setUser, signOut }}>{children}</Ctx.Provider>;
}
