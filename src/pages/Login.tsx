import { useCallback, useEffect, useRef, useState } from 'react';
import { Building2, Eye, EyeOff, Lock, Mail, Moon, Sparkles, Sun } from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import { useI18n } from '@/i18n/I18nProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { Button } from '@/components/ui/button';
import { Input, Field } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { isDemoMode } from '@/lib/supabase';
import { cn } from '@/lib/utils';

const DEMO_IDENTITY_HINTS: { email: string; role: string }[] = [
  { email: 'admin@auguy.be', role: 'role.admin' },
  { email: 'client@auguy.be', role: 'role.client' },
  { email: 'partner@auguy.be', role: 'role.partner' },
  { email: 'viewer@auguy.be', role: 'role.viewer' },
];

/** Pointer-tracked 3D parallax hook: returns normalized cursor offsets (-1..1). */
function usePointerParallax(enabled = true) {
  const [p, setP] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const nx = (e.clientX / window.innerWidth) * 2 - 1;
        const ny = (e.clientY / window.innerHeight) * 2 - 1;
        setP({ x: nx, y: ny });
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(raf);
    };
  }, [enabled]);
  return p;
}

export default function Login() {
  const { signIn, signInGoogle } = useAuth();
  const { t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const [email, setEmail] = useState('admin@auguy.be');
  const [password, setPassword] = useState('demo');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Reduced-motion respect
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);
  const p = usePointerParallax(!reduced);
  const raf = useRef(0);
  const sceneRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  /** Apply parallax transforms directly to DOM (no re-render per mousemove). */
  const applyParallax = useCallback(
    (x: number, y: number) => {
      const scene = sceneRef.current;
      const card = cardRef.current;
      if (scene) {
        scene.style.setProperty('--mx', `${x}`);
        scene.style.setProperty('--my', `${y}`);
        scene.style.transform = `rotateX(${(-y * 3).toFixed(2)}deg) rotateY(${(x * 3).toFixed(2)}deg)`;
      }
      if (card) {
        card.style.transform = `rotateX(${(-y * 7).toFixed(2)}deg) rotateY(${(x * 9).toFixed(2)}deg) translateZ(0)`;
      }
      // Spotlight follows the cursor
      const glow = document.getElementById('login-spotlight');
      if (glow) {
        glow.style.background = `radial-gradient(600px 400px at ${((x + 1) / 2) * 100}% ${((y + 1) / 2) * 100}%, hsl(var(--gold) / 0.14), transparent 65%)`;
      }
    },
    [],
  );

  useEffect(() => {
    if (!reduced) applyParallax(p.x, p.y);
  }, [p, reduced, applyParallax]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
      // Router bounces off /login automatically via RedirectIfAuthed
    } catch {
      setError(t('auth.invalid'));
      setBusy(false);
    }
  };

  return (
    <div
      className="app-bg relative flex min-h-screen overflow-hidden"
      onPointerMove={(e) => {
        if (reduced) return;
        cancelAnimationFrame(raf.current);
        raf.current = requestAnimationFrame(() => {
          const nx = (e.clientX / window.innerWidth) * 2 - 1;
          const ny = (e.clientY / window.innerHeight) * 2 - 1;
          applyParallax(nx, ny);
        });
      }}
    >
      {/* Cursor spotlight */}
      <div id="login-spotlight" className="pointer-events-none absolute inset-0 transition-opacity" />

      {/* Theme toggle */}
      <button
        onClick={toggleTheme}
        aria-label="Toggle theme"
        className="focusable absolute right-5 top-5 z-30 rounded-full border border-border bg-card/70 p-2.5 text-muted-foreground backdrop-blur transition hover:border-gold/40 hover:text-gold"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      {/* ── 3D brand scene (desktop) ─────────────────────────────── */}
      <div className="perspective-1200 relative hidden flex-1 items-center justify-center overflow-hidden lg:flex">
        <div ref={sceneRef} className="preserve-3d relative h-full w-full transition-transform duration-200 ease-out will-change-transform">
          {/* Spotlight default */}
          <div className="pointer-events-none absolute inset-0" id="spotlight-default" />

          {/* Floating glass panels (parallax depth layers) */}
          <div
            className="absolute left-[8%] top-[12%] h-40 w-56 rounded-2xl border border-gold/20 bg-card/40 shadow-soft backdrop-blur-md animate-float"
            style={{ transform: 'translateZ(-80px)' }}
          >
            <div className="p-4">
              <div className="mb-3 flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-gold/20 p-1.5"><Building2 className="h-5 w-5 text-gold" /></div>
                <div>
                  <div className="h-2.5 w-24 rounded-full bg-foreground/15" />
                  <div className="mt-1.5 h-2 w-16 rounded-full bg-foreground/10" />
                </div>
              </div>
              <div className="h-2 w-full rounded-full bg-foreground/10" />
              <div className="mt-2 h-2 w-3/4 rounded-full bg-foreground/10" />
              <div className="mt-4 flex gap-2">
                <div className="h-6 w-14 rounded-full bg-gold/25" />
                <div className="h-6 w-14 rounded-full bg-foreground/10" />
              </div>
            </div>
          </div>

          <div
            className="absolute right-[10%] top-[20%] w-64 rounded-2xl border border-border/60 bg-card/50 p-4 shadow-soft backdrop-blur-md animate-float"
            style={{ transform: 'translateZ(-40px)', animationDelay: '-2.5s' }}
          >
            <div className="flex items-center justify-between">
              <div className="h-2.5 w-20 rounded-full bg-foreground/15" />
              <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-gold/60 text-[10px] font-bold text-gold">92</div>
            </div>
            {/* mini sparkline */}
            <svg viewBox="0 0 200 48" className="mt-3 w-full">
              <defs>
                <linearGradient id="spark" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--gold))" stopOpacity="0.5" />
                  <stop offset="100%" stopColor="hsl(var(--gold))" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d="M0 38 L25 34 L50 36 L75 26 L100 28 L125 18 L150 20 L175 10 L200 12" fill="none" stroke="hsl(var(--gold))" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M0 38 L25 34 L50 36 L75 26 L100 28 L125 18 L150 20 L175 10 L200 12 L200 48 L0 48 Z" fill="url(#spark)" />
            </svg>
          </div>

          <div
            className="absolute bottom-[18%] left-[16%] w-72 rounded-2xl border border-border/60 bg-card/50 p-4 shadow-soft backdrop-blur-md"
            style={{ transform: 'translateZ(-60px)' }}
          >
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-gold" />
              <div className="h-2.5 w-32 rounded-full bg-foreground/15" />
            </div>
            <div className="mt-3 space-y-2">
              <div className="flex items-center gap-2"><div className="h-2 w-2 rounded-full bg-danger" /><div className="h-2 w-40 rounded-full bg-foreground/10" /></div>
              <div className="flex items-center gap-2"><div className="h-2 w-2 rounded-full bg-warning" /><div className="h-2 w-28 rounded-full bg-foreground/10" /></div>
              <div className="flex items-center gap-2"><div className="h-2 w-2 rounded-full bg-success" /><div className="h-2 w-36 rounded-full bg-foreground/10" /></div>
            </div>
          </div>

          {/* Skyline silhouette */}
          <div className="absolute bottom-0 left-0 right-0 h-48 opacity-[0.16]" style={{ transform: 'translateZ(-120px)' }}>
            <svg viewBox="0 0 1200 200" className="h-full w-full" preserveAspectRatio="none">
              <path
                d="M0 200 L0 130 L60 130 L60 100 L120 100 L120 140 L190 140 L190 80 L210 80 L210 60 L230 60 L230 80 L250 80 L250 150 L330 150 L330 110 L400 110 L400 90 L470 90 L470 130 L540 130 L540 70 L560 70 L560 45 L580 45 L580 70 L600 70 L600 120 L680 120 L680 95 L750 95 L750 125 L820 125 L820 85 L890 85 L890 115 L960 115 L960 140 L1040 140 L1040 105 L1110 105 L1110 135 L1200 135 L1200 200 Z"
                fill="hsl(var(--foreground))"
              />
            </svg>
          </div>

          {/* Headline */}
          <div className="relative z-10 max-w-lg px-12" style={{ transform: 'translateZ(40px)' }}>
            <Badge tone="gold" className="mb-5">
              <Sparkles className="h-3 w-3" /> AI-powered coordination OS
            </Badge>
            <h1 className="text-balance text-4xl font-bold leading-tight">
              Your portfolio, <span className="gold-text">one copilot.</span>
            </h1>
            <p className="mt-4 max-w-md text-balance text-muted-foreground">
              Centralize every property, document and euro. Coordinate owners, partners and works. Anticipate deadlines, anomalies and risks — before they cost you.
            </p>
            <div className="mt-8 grid grid-cols-3 gap-3">
              {[
                { k: '100%', v: 'centralized' },
                { k: '< 5 min', v: 'reports' },
                { k: '< 30 s', v: 'field missions' },
              ].map((s) => (
                <div key={s.k} className="rounded-xl border border-border/70 bg-card/40 p-3 backdrop-blur-sm">
                  <p className="gold-text text-lg font-bold">{s.k}</p>
                  <p className="text-xs text-muted-foreground">{s.v}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Login card (3D tilt) ─────────────────────────────────── */}
      <div className="perspective-1200 relative flex flex-1 items-center justify-center px-6 py-12">
        <div
          ref={cardRef}
          className="preserve-3d relative w-full max-w-md transition-transform duration-200 ease-out will-change-transform"
        >
          <div className="surface rounded-2xl p-8 shadow-soft backdrop-blur-xl sm:p-10">
            {/* Logo */}
            <div className="mb-8 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold shadow-gold">
                <Building2 className="h-6 w-6 text-black" />
              </div>
              <div>
                <p className="text-lg font-bold leading-none">Auguy <span className="gold-text">Copilot</span></p>
                <p className="mt-1 text-xs text-muted-foreground">{t('auth.tagline')}</p>
              </div>
            </div>

            {isDemoMode && (
              <div className="mb-6 rounded-xl border border-gold/25 bg-gold-soft p-3.5">
                <p className="text-xs font-semibold text-gold">{t('auth.demoModeBanner')}</p>
                <div className="mt-2 grid gap-0.5">
                  {DEMO_IDENTITY_HINTS.map((d) => (
                    <button
                      key={d.email}
                      type="button"
                      onClick={() => { setEmail(d.email); setPassword('demo'); }}
                      className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs transition hover:bg-gold/10 focusable"
                    >
                      <span className="text-foreground/80">{d.email}</span>
                      <Badge tone="muted">{t(d.role as never)}</Badge>
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Password: <code className="rounded bg-gold/15 px-1 py-0.5 font-semibold text-gold">demo</code>
                </p>
              </div>
            )}

            <form onSubmit={submit} className="space-y-4">
              <Field label={t('auth.email')}>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email" required className="h-11 pl-9"
                  />
                </div>
              </Field>
              <Field label={t('auth.password')}>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type={showPw ? 'text' : 'password'} value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password" required className="h-11 pl-9 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    className="focusable absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>

              {error && (
                <p className="animate-pop rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
                  {error}
                </p>
              )}

              <Button type="submit" className="h-11 w-full text-base" size="lg" disabled={busy}>
                {busy ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-black/30 border-t-black" />
                    {t('common.loading')}
                  </span>
                ) : (
                  t('auth.signIn')
                )}
              </Button>
            </form>

            <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" /> {t('auth.orEmail')} <span className="h-px flex-1 bg-border" />
            </div>

            <Button type="button" variant="outline" className="h-11 w-full" onClick={() => void signInGoogle()}>
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="currentColor" d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z" />
              </svg>
              {t('auth.google')}
            </Button>

            <p className="mt-6 text-center text-[11px] leading-relaxed text-muted-foreground">
              GDPR · EU hosting · Grounded AI — answers only from your records
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
