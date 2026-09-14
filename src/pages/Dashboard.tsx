import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, Building2, CalendarClock, ChevronRight,
  LineChart, Sparkles, Wallet,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import { useData } from '@/api/DataProviderContext';
import { useI18n } from '@/i18n/I18nProvider';
import { KpiCard } from '@/components/KpiCard';
import { TimelineFeed } from '@/components/TimelineFeed';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { computeHealthScore } from '@/lib/health-score';
import { complianceDeadlines, detectAnomalies, projectRisks } from '@/lib/analytics';
import { euros, formatDate } from '@/lib/utils';
import { bannerArt } from '@/lib/covers';
import type { TranslationKey } from '@/i18n/dictionaries';
import type { FinanceEntry, Project, Property, Task, WeeklyBrief } from '@/types';

export default function Dashboard() {
  const { session } = useAuth();
  const { t } = useI18n();
  const data = useData();

  const [props, setProps] = useState<Property[] | null>(null);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [finance, setFinance] = useState<FinanceEntry[] | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [brief, setBrief] = useState<WeeklyBrief | null>(null);

  useEffect(() => {
    let alive = true;
    void data.listProperties().then((p) => alive && setProps(p));
    void data.listProjects().then(async (pr) => {
      if (!alive) return;
      setProjects(pr);
      const tsk = await Promise.all(pr.slice(0, 8).map((p) => data.listTasks(p.id)));
      if (alive) setTasks(tsk.flat());
    });
    void data.listFinance().then((f) => alive && setFinance(f));
    void data.weeklyBrief().then((b) => alive && setBrief(b));
    return () => { alive = false; };
  }, [data]);

  const stats = useMemo(() => {
    if (!props || !projects || !finance) return null;
    const totalValue = props.reduce((a, p) => a + p.currentValue, 0);
    const yields = props.map((p) => p.annualYieldPct).filter((y): y is number => y != null);
    const avgYield = yields.length ? yields.reduce((a, b) => a + b, 0) / yields.length : null;
    const activeWorks = projects.filter((p) => p.status !== 'done').length;
    const income = finance.filter((f) => f.type === 'income').reduce((a, f) => a + f.amountCents, 0);
    const expense = finance.filter((f) => f.type === 'expense').reduce((a, f) => a + f.amountCents, 0);
    return { totalValue, avgYield, activeWorks, income, expense };
  }, [props, projects, finance]);

  const alerts = useMemo(() => {
    if (!props || !projects || !finance) return [];
    const out: { severity: 'critical' | 'warning'; title: string; link: string }[] = [];
    for (const d of complianceDeadlines(props, 60)) {
      out.push({
        severity: d.daysLeft < 0 ? 'critical' : 'warning',
        title:
          d.daysLeft < 0
            ? `${d.kind.toUpperCase()} expired (${Math.abs(d.daysLeft)}d) — ${d.propertyName}`
            : `${d.kind.toUpperCase()} due in ${d.daysLeft}d — ${d.propertyName}`,
        link: `/properties/${d.propertyId}`,
      });
    }
    for (const a of detectAnomalies(finance).slice(0, 3)) {
      out.push({ severity: 'critical', title: a.reason, link: `/properties/${a.entry.propertyId}?tab=finance` });
    }
    for (const r of projectRisks(projects, tasks).slice(0, 3)) {
      out.push({ severity: 'warning', title: `${r.project.title}: ${r.reason}`, link: `/projects?focus=${r.project.id}` });
    }
    return out.slice(0, 7);
  }, [props, projects, finance, tasks]);

  const health = useMemo(() => {
    if (!props?.length) return null;
    const scored = props.map((p) => ({ name: p.name, id: p.id, score: computeHealthScore(p).total }));
    const avg = Math.round(scored.reduce((a, b) => a + b.score, 0) / scored.length);
    const worst = [...scored].sort((a, b) => a.score - b.score)[0];
    return { avg, worst };
  }, [props]);

  // Portfolio value distribution per property (simple bar chart)
  const valueBars = useMemo(() => {
    if (!props?.length) return [];
    const total = props.reduce((a, p) => a + p.currentValue, 0) || 1;
    return props.map((p) => ({ name: p.name, pct: Math.round((p.currentValue / total) * 100), value: p.currentValue }));
  }, [props]);

  if (!props || !projects || !finance) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36 w-full rounded-2xl" />
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  const firstName = session?.user.fullName.split(' ')[0] ?? '';

  return (
    <div className="space-y-6">
      {/* Hero banner */}
      <div className="relative overflow-hidden rounded-2xl border border-border/80 animate-fade-up">
        <img src={bannerArt(session?.organization.id ?? 'auguy')} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/45 to-transparent" />
        <div className="relative flex flex-wrap items-end justify-between gap-4 p-6 sm:p-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-gold">{session?.organization?.name}</p>
            <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">
              {t('dash.hello')}, {firstName} 👋
            </h1>
            <p className="mt-1 text-sm text-white/70">
              {props.length} {t('dash.kpi.properties').toLowerCase()} · {stats?.activeWorks ?? 0} active works ·{' '}
              {health ? `${t('prop.health')} ${health.avg}/100` : ''}
            </p>
          </div>
          <Link
            to="/reports"
            className="group inline-flex items-center gap-2 rounded-lg bg-gold px-4 py-2.5 text-sm font-semibold text-black shadow-gold transition hover:brightness-110 focusable"
          >
            {t('rep.generate')} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard label={t('dash.kpi.properties')} value={String(props.length)} icon={<Building2 className="h-5 w-5" />} />
        <KpiCard label={t('dash.kpi.value')} value={euros(stats?.totalValue ?? 0)} icon={<Wallet className="h-5 w-5" />} tone="gold" />
        <KpiCard
          label={t('dash.kpi.yield')}
          value={stats?.avgYield != null ? `${stats.avgYield.toFixed(1)}%` : '—'}
          icon={<LineChart className="h-5 w-5" />}
          tone="success"
        />
        <KpiCard label={t('dash.kpi.activeWorks')} value={String(stats?.activeWorks ?? 0)} icon={<CalendarClock className="h-5 w-5" />} tone="warning" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Critical alerts */}
        <Card className="surface lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-gold" /> {t('dash.alerts')}
            </CardTitle>
            <Badge tone={alerts.some((a) => a.severity === 'critical') ? 'danger' : 'success'}>
              {alerts.length === 0 ? t('dash.noAlerts') : `${alerts.length}`}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-2">
            {alerts.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">{t('dash.noAlerts')} ✨</p>
            )}
            {alerts.map((a, i) => (
              <Link
                key={i}
                to={a.link}
                className="group flex items-center gap-3 rounded-lg border border-border/70 p-3 transition-all hover:border-gold/40 hover:bg-muted/40 focusable"
              >
                <span className={`h-2 w-2 shrink-0 rounded-full ${a.severity === 'critical' ? 'bg-danger' : 'bg-warning'}`} />
                <span className="min-w-0 flex-1 truncate text-sm">{a.title}</span>
                <Badge tone={a.severity === 'critical' ? 'danger' : 'warning'}>
                  {t(`severity.${a.severity}` as TranslationKey)}
                </Badge>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </Link>
            ))}
          </CardContent>
        </Card>

        {/* Health + portfolio distribution */}
        <div className="space-y-4">
          <Card className="surface">
            <CardHeader><CardTitle>{t('dash.health')}</CardTitle></CardHeader>
            <CardContent>
              {health && (
                <div className="flex items-center gap-4">
                  <div className="relative flex h-20 w-20 items-center justify-center rounded-full border-4 border-gold/70">
                    <span className="text-2xl font-bold text-gold">{health.avg}</span>
                  </div>
                  <div className="min-w-0 text-sm">
                    <p className="text-muted-foreground">{t('prop.health')} moyen</p>
                    {health.worst && (
                      <Link to={`/properties/${health.worst.id}`} className="mt-1 block truncate text-xs text-muted-foreground hover:text-gold">
                        ⚠ {t('common.deadline')}: <span className="text-foreground">{health.worst.name} ({health.worst.score})</span>
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="surface">
            <CardHeader><CardTitle className="flex items-center gap-2"><Wallet className="h-4 w-4 text-gold" /> {t('dash.kpi.value')}</CardTitle></CardHeader>
            <CardContent className="space-y-2.5">
              {valueBars.map((b) => (
                <div key={b.name}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="truncate text-muted-foreground">{b.name}</span>
                    <span className="font-medium">{b.pct}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all duration-700" style={{ width: `${b.pct}%` }} />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* AI brief */}
      <Card className="surface border-gold/25">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-gold" /> {t('dash.aiBrief')}
          </CardTitle>
          <Link to="/ai" className="text-xs font-medium text-gold hover:underline">{t('nav.ai')} →</Link>
        </CardHeader>
        <CardContent>
          {!brief ? (
            <div className="space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-1/2" /></div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              <p className="text-sm text-muted-foreground">{brief.summary}</p>
              <div className="space-y-2">
                {brief.priorities.slice(0, 3).map((p, i) => (
                  <div key={i} className="flex items-start gap-2 text-sm">
                    <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${p.severity === 'critical' ? 'bg-danger' : p.severity === 'warning' ? 'bg-warning' : 'bg-gold'}`} />
                    <p className="min-w-0"><span className="font-medium">{p.title}</span></p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent timeline */}
      <Card className="surface">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>{t('dash.recent')}</CardTitle>
          <Link to="/timeline" className="text-xs font-medium text-gold hover:underline">{t('common.viewAll')} →</Link>
        </CardHeader>
        <CardContent>
          <TimelineFeed limit={8} />
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        {t('rep.period')}: {formatDate(new Date(Date.now() - 7 * 86_400_000).toISOString())} → {formatDate(new Date().toISOString())}
      </p>
    </div>
  );
}
