import type { AppUser, Organization } from '@/types';

export type Session = { user: AppUser; organization: Organization } | null;

/**
 * Auth provider abstraction. Two implementations:
 * - SupabaseAuthProvider (production): Supabase Auth (email + Google), JWT with role claim.
 * - DemoAuthProvider (bundled demo): in-memory, seeded demo identities.
 *
 * The app never talks to Supabase Auth directly — it always goes through this interface,
 * so the demo experience and the production path stay strictly separated.
 */
export interface AuthProvider {
  getSession(): Promise<Session>;
  signInWithPassword(email: string, password: string): Promise<Session>;
  signInWithGoogle(): Promise<Session>;
  signOut(): Promise<void>;
  onAuthStateChange(cb: (session: Session) => void): () => void;
}

export class AuthError extends Error {}
