import type { AuthProvider, Session } from './types';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppUser } from '@/types';

/**
 * Supabase auth provider (production path).
 * Maps Supabase JWT user_metadata (role, organization_id) to AppUser.
 */
export class SupabaseAuthProvider implements AuthProvider {
  private client: SupabaseClient;
  private listeners = new Set<(s: Session) => void>();

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  private async loadSession(): Promise<Session> {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw new Error(error.message);
    const su = data.session?.user;
    if (!su) return null;
    const meta = (su.user_metadata ?? {}) as {
      full_name?: string;
      role?: string;
      organization_id?: string;
    };
    const user: AppUser = {
      id: su.id,
      email: su.email ?? '',
      fullName: meta.full_name ?? su.email?.split('@')[0] ?? 'User',
      role: (meta.role as AppUser['role']) ?? 'viewer',
      organizationId: meta.organization_id ?? '',
    };
    return {
      user,
      organization: { id: user.organizationId, name: 'Auguy Relais Immobilier', slug: 'auguy' },
    };
  }

  async getSession(): Promise<Session> {
    return this.loadSession();
  }

  async signInWithPassword(email: string, password: string): Promise<Session> {
    const { error } = await this.client.auth.signInWithPassword({ email, password });
    if (error) throw new Error('invalid');
    return this.loadSession();
  }

  async signInWithGoogle(): Promise<Session> {
    const { error } = await this.client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) throw new Error(error.message);
    return null;
  }

  async signOut(): Promise<void> {
    await this.client.auth.signOut();
  }

  onAuthStateChange(cb: (s: Session) => void): () => void {
    const sub = this.client.auth.onAuthStateChange(async () => {
      cb(await this.loadSession());
    });
    return () => sub.data.subscription.unsubscribe();
  }
}
