import { demoDb } from '@/data/demo-data';
import type { AppUser, Organization } from '@/types';
import type { AuthProvider, Session } from './types';
import { AuthError } from './types';

const STORAGE_KEY = 'auguy.demo.session';

/** Bundled demo auth — full RBAC experience without any external service. */
export class DemoAuthProvider implements AuthProvider {
  private listeners = new Set<(s: Session) => void>();

  private emit(session: Session) {
    try {
      if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify({ userId: session.user.id }));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    this.listeners.forEach((l) => l(session));
  }

  private current(): Session {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const { userId } = JSON.parse(raw) as { userId: string };
      const user = demoDb.users.find((u) => u.id === userId);
      if (!user) return null;
      return { user, organization: demoDb.organization };
    } catch {
      return null;
    }
  }

  async getSession(): Promise<Session> {
    return this.current();
  }

  async signInWithPassword(email: string, password: string): Promise<Session> {
    const user = demoDb.users.find((u) => u.email.toLowerCase() === email.toLowerCase().trim());
    // Demo convention: password is always "demo" (clearly displayed on the login screen).
    if (!user || password !== 'demo') throw new AuthError('invalid');
    const session: Session = { user, organization: demoDb.organization };
    this.emit(session);
    return session;
  }

  async signInWithGoogle(): Promise<Session> {
    // In demo mode "Google" signs in as the admin demo identity.
    const user = demoDb.users.find((u) => u.role === 'admin') as AppUser;
    const session: Session = { user, organization: demoDb.organization };
    this.emit(session);
    return session;
  }

  async signOut(): Promise<void> {
    this.emit(null);
  }

  onAuthStateChange(cb: (s: Session) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}
