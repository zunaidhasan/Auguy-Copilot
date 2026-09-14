import { useCallback, useEffect, useState } from 'react';
import { Download, FileBarChart, Plus } from 'lucide-react';
import { useData } from '@/api/DataProviderContext';
import { useI18n } from '@/i18n/I18nProvider';
import { useAuth } from '@/auth/AuthProvider';
import { formatDate } from '@/lib/utils';
import { can } from '@/lib/rbac';
import { downloadReport } from '@/lib/report';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Select } from '@/components/ui/input';
import { Skeleton, EmptyState } from '@/components/ui/skeleton';
import type { Property, Report } from '@/types';

export default function Reports() {
  const { t } = useI18n();
  const { session } = useAuth();
  const data = useData();
  const [reports, setReports] = useState<Report[] | null>(null);
  const [props, setProps] = useState<Property[]>([]);
  const [propertyId, setPropertyId] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    void data.listReports().then(setReports);
    void data.listProperties().then(setProps);
  }, [data]);

  useEffect(load, [load]);

  const generate = async () => {
    setBusy(true);
    try {
      await data.generateReport(propertyId || undefined);
      load();
    } finally {
      setBusy(false);
    }
  };

  const download = async (r: Report) => {
    const [properties, projects, timeline] = await Promise.all([
      data.listProperties(), data.listProjects(), data.listTimeline({ propertyId: r.propertyId }),
    ]);
    downloadReport(r, {
      orgName: session?.organization?.name ?? 'Auguy',
      properties, projects, timeline,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t('rep.title')}</h1>
        <div className="flex items-center gap-2">
          <Select value={propertyId} onChange={(e) => setPropertyId(e.target.value)} className="w-56">
            <option value="">Tout le portefeuille</option>
            {props.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          {can(session?.user, 'report.generate') && (
            <Button onClick={() => void generate()} disabled={busy}>
              <Plus className="h-4 w-4" /> {busy ? t('rep.generating') : t('rep.generate')}
            </Button>
          )}
        </div>
      </div>

      {!reports && <Skeleton className="h-48 w-full" />}
      {reports && reports.length === 0 && (
        <EmptyState icon={<FileBarChart className="h-8 w-8 text-muted-foreground" />} title={t('rep.empty')} />
      )}

      <div className="space-y-3">
        {reports?.map((r) => (
          <Card key={r.id}>
            <CardContent className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{r.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {t('rep.period')}: {formatDate(r.periodStart)} → {formatDate(r.periodEnd)} · {formatDate(r.generatedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="gold">{r.metrics.healthScore ?? '—'}/100</Badge>
                  <Button size="sm" variant="outline" onClick={() => void download(r)}>
                    <Download className="h-3.5 w-3.5" /> {t('rep.download')}
                  </Button>
                </div>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">{r.summary}</p>
              <ul className="mt-3 space-y-1.5">
                {r.aiHighlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                    {h}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
