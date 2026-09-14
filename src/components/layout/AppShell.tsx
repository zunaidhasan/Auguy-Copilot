import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell, Building2, FileText, Hammer, LayoutDashboard, LogOut, Menu, Moon,
  ScrollText, Search, Settings, Sparkles, Sun, Users, X,
} from 'lucide-react';
import { cn, initials } from '@/lib/utils';
import { useAuth } from '@/auth/AuthProvider';
import { useI18n } from '@/i18n/I18nProvider';
import { can, type Permission } from '@/lib/rbac';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { isDemoMode } from '@/lib/supabase';
import { useOnlineStatus } from '@/hooks/useRealtime';
import { useData } from '@/api/DataProviderContext';
import { useTheme } from '@/theme/ThemeProvider';
import { avatarArt } from '@/lib/covers';
import type { TranslationKey } from '@/i18n/dictionaries';
import type { Notification } from '@/types';

type NavItem = { to: string; labelKey: TranslationKey; icon: React.ReactNode; perm: Permission; end?: boolean };

export function AppShell() {
  const { session, signOut } = useAuth();
  const { t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const data = useData();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<Notification[]>([]);

  useEffect(() => {
    let alive = true;
    const load = () => data.listNotifications().then((n) => alive && setNotifs(n));
    load();
    const iv = setInterval(load, 20_000);
    return () => { alive = false; clearInterval(iv); };
  }, [data]);

  const unread = notifs.filter((n) => !n.read).length;

  const NAV: NavItem[] = [
    { to: '/', labelKey: 'nav.dashboard', icon: <LayoutDashboard className="h-4 w-4" />, perm: 'dashboard.view', end: true },
    { to: '/properties', labelKey: 'nav.properties', icon: <Building2 className="h-4 w-4" />, perm: 'property.view' },
    { to: '/projects', labelKey: 'nav.projects', icon: <Hammer className="h-4 w-4" />, perm: 'project.view' },
    { to: '/documents', labelKey: 'nav.documents', icon: <FileText className="h-4 w-4" />, perm: 'document.view' },
    { to: '/timeline', labelKey: 'nav.timeline', icon: <ScrollText className="h-4 w-4" />, perm: 'property.view' },
    { to: '/reports', labelKey: 'nav.reports', icon: <FileText className="h-4 w-4" />, perm: 'report.view' },
    { to: '/ai', labelKey: 'nav.ai', icon: <Sparkles className="h-4 w-4" />, perm: 'ai.chat' },
    { to: '/partners', labelKey: 'nav.partners', icon: <Users className="h-4 w-4" />, perm: 'partner.view' },
    { to: '/settings', labelKey: 'nav.settings', icon: <Settings className="h-4 w-4" />, perm: 'dashboard.view' },
  ];

  const user = session?.user;
  if (!user) return null;

  const items = NAV.filter((i) => can(user, i.perm));
  const avatar = avatarArt(user.id, initials(user.fullName));

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2.5 border-b border-border/70 px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gold shadow-gold">
          <Building2 className="h-4.5 w-4.5 text-black" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold leading-tight">Auguy <span className="gold-text">Copilot</span></p>
          <p className="truncate text-[10px] uppercase tracking-widest text-muted-foreground">{session?.organization?.name}</p>
        </div>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto p-3" aria-label="Main">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              cn(
                'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all focusable',
                isActive
                  ? 'bg-gold-soft text-gold shadow-[inset_2px_0_0_0] shadow-gold'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )
            }
          >
            {item.icon}
            <span className="flex-1">{t(item.labelKey)}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-border/70 p-3">
        <div className="mb-2 flex items-center gap-3 px-2">
          <img src={avatar} alt="" className="h-9 w-9 rounded-full ring-2 ring-gold/30" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user.fullName}</p>
            <p className="truncate text-xs text-muted-foreground">{t(`role.${user.role}` as TranslationKey)}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={() => void signOut()}>
            <LogOut className="h-3.5 w-3.5" /> {t('auth.signOut')}
          </Button>
          <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="app-bg min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-border/70 bg-sidebar lg:block">
        {sidebar}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-border bg-sidebar animate-fade-up">
            <button className="focusable absolute right-3 top-4 p-2" onClick={() => setMobileOpen(false)} aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-60">
        <header className="glass sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border/70 px-4 sm:px-6">
          <button className="focusable rounded-lg p-1.5 hover:bg-muted lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <button
            onClick={() => navigate('/search')}
            className="focusable flex h-9 flex-1 items-center gap-2 rounded-lg border border-input bg-background/60 px-3 text-sm text-muted-foreground transition hover:border-gold/40 hover:text-foreground"
          >
            <Search className="h-4 w-4" />
            <span className="hidden sm:inline">{t('search.placeholder')}</span>
            <span className="sm:hidden">{t('nav.search')}</span>
            <kbd className="ml-auto hidden rounded border border-border bg-muted px-1.5 text-[10px] md:inline">⌘K</kbd>
          </button>
          {!online && <Badge tone="warning">{t('state.offline')}</Badge>}
          {isDemoMode && <Badge tone="gold">{t('state.demo')}</Badge>}
          <button
            className="focusable relative rounded-lg p-2 transition hover:bg-muted"
            onClick={() => setNotifOpen((v) => !v)}
            aria-label={t('nav.notifications')}
          >
            <Bell className="h-5 w-5" />
            {unread > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 animate-pop items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
                {unread}
              </span>
            )}
          </button>
        </header>

        {notifOpen && (
          <>
            <div className="fixed inset-0 z-20" onClick={() => setNotifOpen(false)} />
            <div className="fixed right-3 top-16 z-30 w-80 overflow-hidden rounded-xl border border-border bg-card shadow-soft animate-fade-up">
              <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
                <p className="text-sm font-semibold">{t('notif.title')}</p>
                <button
                  className="focusable rounded text-xs text-gold hover:underline"
                  onClick={async () => { await data.markAllNotificationsRead(); setNotifs(await data.listNotifications()); }}
                >
                  {t('notif.markAll')}
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto">
                {notifs.length === 0 && <p className="p-5 text-center text-sm text-muted-foreground">{t('notif.empty')}</p>}
                {notifs.map((n) => (
                  <button
                    key={n.id}
                    className={cn(
                      'block w-full border-b border-border/40 p-3.5 text-left transition hover:bg-muted/50 focusable',
                      !n.read && 'bg-gold-soft/40',
                    )}
                    onClick={async () => {
                      await data.markNotificationRead(n.id);
                      setNotifs(await data.listNotifications());
                      if (n.link) navigate(n.link);
                      setNotifOpen(false);
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium">{n.title}</p>
                      <Badge tone={n.severity === 'critical' ? 'danger' : n.severity === 'warning' ? 'warning' : 'muted'}>
                        {t(`severity.${n.severity}` as TranslationKey)}
                      </Badge>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.body}</p>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <main className="mx-auto w-full max-w-6xl px-4 py-6 pb-24 sm:px-6 lg:pb-10" id="main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
