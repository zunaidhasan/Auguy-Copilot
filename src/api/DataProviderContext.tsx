import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { DataProvider } from './provider';
import { DemoDataProvider } from './demo-provider';
import { SupabaseDataProvider } from './supabase-provider';
import { isDemoMode } from '@/lib/supabase';
import { useAuth } from '@/auth/AuthProvider';
import type { AppUser } from '@/types';

const DataProviderContext = createContext<DataProvider | null>(null);

export function DataProviderProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();

  const provider = useMemo<DataProvider | null>(() => {
    if (!session) return null;
    if (isDemoMode) return new DemoDataProvider(session.user as AppUser);
    return new SupabaseDataProvider(session.user as AppUser);
  }, [session?.user?.id, session?.user?.role]); // eslint-disable-line react-hooks/exhaustive-deps

  return <DataProviderContext.Provider value={provider}>{children}</DataProviderContext.Provider>;
}

export function useData(): DataProvider {
  const ctx = useContext(DataProviderContext);
  if (!ctx) throw new Error('useData must be used inside <DataProviderProvider> with an active session');
  return ctx;
}

/** Safe variant for components rendered before login. */
export function useDataOrNull(): DataProvider | null {
  return useContext(DataProviderContext);
}
