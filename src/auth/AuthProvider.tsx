import type { AuthProvider } from '@/auth/types';
import { isDemoMode } from '@/lib/supabase';
import { DemoAuthProvider } from '@/auth/demo-auth';
import { SupabaseAuthProvider } from '@/auth/supabase-auth';
import { requireSupabase } from '@/lib/supabase';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

type AuthContextValue = {
  session: Session;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signInGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
};

import type { Session } from '@/auth/types';

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProviderComponent({ children }: { children: ReactNode }) {
  const provider = useMemo<AuthProvider>(
    () => (isDemoMode ? new DemoAuthProvider() : new SupabaseAuthProvider(requireSupabase())),
    [],
  );

  const [session, setSession] = useState<Session>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    provider.getSession().then((s) => {
      if (mounted) {
        setSession(s);
        setLoading(false);
      }
    });
    const off = provider.onAuthStateChange((s: Session) => setSession(s));
    return () => {
      mounted = false;
      off();
    };
  }, [provider]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      loading,
      signIn: async (email, password) => {
        await provider.signInWithPassword(email, password);
      },
      signInGoogle: async () => {
        await provider.signInWithGoogle();
      },
      signOut: async () => {
        await provider.signOut();
      },
    }),
    [session, loading, provider],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProviderComponent>');
  return ctx;
}
