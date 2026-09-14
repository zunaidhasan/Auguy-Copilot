import { useEffect, useState } from 'react';
import { useAuth } from '@/auth/AuthProvider';
import { useData } from '@/api/DataProviderContext';
import { useI18n } from '@/i18n/I18nProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/input';
import { Tabs } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate, initials } from '@/lib/utils';
import { can } from '@/lib/rbac';
import { isDemoMode } from '@/lib/supabase';
import type { AppUser, AuditEntry } from '@/types';

type Tab = 'general' | 'members' | 'audit';

export default function Settings() {
  const { session } = useAuth();
  const { t, locale, setLocale, locales, localeLabel } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const data = useData();
  const user = session?.user;
  const [tab, setTab] = useState<Tab>('general');

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-bold tracking-tight">{t('set.title')}</h1>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'general', label: t('set.title') },
          ...(can(user, 'users.manage') ? [{ value: 'members' as Tab, label: t('set.members') }] : []),
          ...(can(user, 'audit.view') ? [{ value: 'audit' as Tab, label: t('set.audit') }] : []),
        ]}
      />

      {tab === 'general' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>{t('set.org')}</CardTitle></CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="font-medium">{session?.organization?.name}</p>
              <p className="text-muted-foreground">Multi-tenant · organization_id: <code>{session?.organization?.id}</code></p>
              <p className="text-xs text-muted-foreground">
                {t('set.dataMode')}: {isDemoMode ? t('set.demoMode') : t('set.supabaseMode')}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{t('set.language')}</CardTitle></CardHeader>
            <CardContent className="max-w-xs">
              <Select value={locale} onChange={(e) => setLocale(e.target.value as typeof locale)}>
                {locales.map((l) => <option key={l} value={l}>{localeLabel(l)}</option>)}
              </Select>
              <p className="mt-2 text-xs text-muted-foreground">FR · EN · NL — i18n-ready from day 1</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{t('set.appearance')}</CardTitle></CardHeader>
            <CardContent>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium">{theme === 'dark' ? t('set.dark') : t('set.light')}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">WCAG AA · gold accent design system</p>
                </div>
                <Button variant="outline" size="sm" onClick={toggleTheme}>
                  {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                  {theme === 'dark' ? t('set.light') : t('set.dark')}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'members' && <MembersTab />}
      {tab === 'audit' && <AuditTab />}
    </div>
  );
}

function MembersTab() {
  const { t } = useI18n();
  const data = useData();
  const [users, setUsers] = useState<AppUser[] | null>(null);

  useEffect(() => {
    void data.listUsers().then(setUsers);
  }, [data]);

  return (
    <Card>
      <CardHeader><CardTitle>{t('set.members')}</CardTitle></CardHeader>
      <CardContent>
        {!users ? <Skeleton className="h-32 w-full" /> : (
          <ul className="divide-y divide-border">
            {users.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gold-soft text-xs font-bold text-gold">
                    {initials(u.fullName)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{u.fullName}</p>
                    <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                  </div>
                </div>
                <Badge tone={u.role === 'admin' ? 'gold' : 'muted'}>{t(`role.${u.role}` as never)}</Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function AuditTab() {
  const { t } = useI18n();
  const data = useData();
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);

  useEffect(() => {
    void data.listAudit().then(setEntries);
  }, [data]);

  return (
    <Card>
      <CardHeader><CardTitle>{t('set.audit')} — immutable</CardTitle></CardHeader>
      <CardContent>
        {!entries ? <Skeleton className="h-32 w-full" /> : entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('common.empty')}</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {entries.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <span className="font-medium">{e.actorName ?? '—'}</span>
                  <span className="text-muted-foreground"> · {e.action} · {e.entity}</span>
                  {e.detail && <span className="block truncate text-xs text-muted-foreground">{e.detail}</span>}
                </div>
                <span className="text-xs text-muted-foreground">{formatDate(e.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
