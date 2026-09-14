import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FileText, Send } from 'lucide-react';
import { useData } from '@/api/DataProviderContext';
import { useI18n } from '@/i18n/I18nProvider';
import { useAuth } from '@/auth/AuthProvider';
import { computeHealthScore } from '@/lib/health-score';
import { euros, formatDate } from '@/lib/utils';
import { can } from '@/lib/rbac';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs } from '@/components/ui/tabs';
import { Skeleton, EmptyState } from '@/components/ui/skeleton';
import { HealthRing } from '@/components/HealthRing';
import { TimelineFeed } from '@/components/TimelineFeed';
import type { Comment, DocumentRecord, FinanceEntry, Property, TimelineEvent } from '@/types';

type Tab = 'overview' | 'finance' | 'documents' | 'timeline';

export default function PropertyDetail() {
  const { id } = useParams<{ id: string }>();
  const { t } = useI18n();
  const { session } = useAuth();
  const data = useData();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();

  const [property, setProperty] = useState<Property | null>(null);
  const [finance, setFinance] = useState<FinanceEntry[] | null>(null);
  const [docs, setDocs] = useState<DocumentRecord[] | null>(null);
  const [timeline, setTimeline] = useState<TimelineEvent[] | null>(null);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const tab = (sp.get('tab') as Tab) || 'overview';

  const load = useCallback(() => {
    if (!id) return;
    void data.getProperty(id).then(setProperty);
    void data.listFinance().then((f) => setFinance(f.filter((x) => x.propertyId === id)));
    void data.listDocuments().then((d) => setDocs(d.filter((x) => x.propertyId === id)));
    void data.listTimeline({ propertyId: id }).then(setTimeline);
    void data.listComments({ propertyId: id }).then(setComments);
  }, [data, id]);

  useEffect(load, [load]);

  if (!property) {
    return (
      <div className="space-y-4">
        <EmptyState title="Property not found" hint="It may belong to another organization or you lack access." />
        <Button variant="outline" onClick={() => navigate('/properties')}>{t('common.back')}</Button>
      </div>
    );
  }

  const hs = computeHealthScore(property);
  const setTab = (v: string) => setSp({ tab: v });

  const addComment = async () => {
    const body = commentDraft.trim();
    if (!body) return;
    await data.addComment(body, { propertyId: property.id });
    setCommentDraft('');
    load();
  };

  return (
    <div className="space-y-5">
      <button onClick={() => navigate('/properties')} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> {t('prop.title')}
      </button>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{property.name}</h1>
          <p className="text-sm text-muted-foreground">
            {property.address}, {property.postalCode} {property.city}, {property.country}
          </p>
        </div>
        <HealthRing score={hs.total} size={72} />
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'overview', label: t('prop.details') },
          { value: 'finance', label: t('nav.reports') === 'Rapports' ? 'Finances' : 'Finance' },
          { value: 'documents', label: t('nav.documents') },
          { value: 'timeline', label: t('nav.timeline') },
        ]}
      />

      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>{t('prop.details')}</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">{t('prop.type')}</dt><dd>{property.type}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">{t('prop.surface')}</dt><dd>{property.surfaceM2} m²</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">{t('prop.value')}</dt><dd>{euros(property.currentValue)}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">{t('prop.rent')}</dt><dd>{property.monthlyRent ? euros(property.monthlyRent) : '—'}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">{t('prop.yield')}</dt><dd>{property.annualYieldPct != null ? `${property.annualYieldPct}%` : '—'}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">{t('prop.tenant')}</dt><dd><Badge tone={property.rentalStatus === 'occupied' ? 'success' : 'warning'}>{property.rentalStatus}</Badge></dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">{t('prop.created')}</dt><dd>{formatDate(property.createdAt)}</dd></div>
                {property.notes && <div className="col-span-2"><dt className="text-xs uppercase tracking-wide text-muted-foreground">Notes</dt><dd>{property.notes}</dd></div>}
              </dl>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle>{t('prop.compliance')}</CardTitle></CardHeader>
              <CardContent>
                <dl className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <dt>PEB {property.pebScore ? `(${property.pebScore})` : ''}</dt>
                    <ComplianceBadge until={property.pebValidUntil} />
                  </div>
                  <div className="flex items-center justify-between">
                    <dt>Électrique</dt>
                    <ComplianceBadge until={property.electricalCertValidUntil} />
                  </div>
                  <div className="flex items-center justify-between">
                    <dt>Assurance</dt>
                    <ComplianceBadge until={property.insuranceValidUntil} />
                  </div>
                </dl>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>{t('prop.health')} — {hs.total}/100</CardTitle></CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {hs.breakdown.map((b) => (
                    <li key={b.criterion} className="flex items-center gap-2 text-sm">
                      <span className={`h-2 w-2 rounded-full ${b.passed ? 'bg-success' : 'bg-warning'}`} />
                      <span className="flex-1">{b.label}</span>
                      <span className="text-xs text-muted-foreground">×{b.weight}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>

          {/* Comments */}
          <Card className="lg:col-span-3">
            <CardHeader><CardTitle>Commentaires</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {(comments ?? []).map((c) => (
                <div key={c.id} className="rounded-md border border-border p-3">
                  <p className="text-sm">{c.body}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{c.authorName} · {formatDate(c.createdAt)}</p>
                </div>
              ))}
              {can(session?.user, 'comment.create') && (
                <div className="flex gap-2">
                  <Input value={commentDraft} onChange={(e) => setCommentDraft(e.target.value)} placeholder="…" />
                  <Button size="icon" onClick={() => void addComment()} aria-label="Send">
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'finance' && (
        <Card>
          <CardHeader><CardTitle>Finances</CardTitle></CardHeader>
          <CardContent>
            {!finance ? <Skeleton className="h-32 w-full" /> : finance.length === 0 ? (
              <EmptyState title={t('common.empty')} />
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2">Label</th><th className="py-2">Type</th><th className="py-2">Montant</th><th className="py-2">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {finance.map((f) => (
                    <tr key={f.id} className="border-b border-border/50">
                      <td className="py-2">{f.label}</td>
                      <td className="py-2"><Badge tone={f.type === 'income' ? 'success' : 'muted'}>{f.type}</Badge></td>
                      <td className={`py-2 font-medium ${f.type === 'income' ? 'text-success' : ''}`}>{euros(f.amountCents)}</td>
                      <td className="py-2 text-muted-foreground">{formatDate(f.date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'documents' && (
        <Card>
          <CardHeader><CardTitle>{t('nav.documents')}</CardTitle></CardHeader>
          <CardContent>
            {!docs ? <Skeleton className="h-32 w-full" /> : docs.length === 0 ? (
              <EmptyState icon={<FileText className="h-8 w-8 text-muted-foreground" />} title={t('common.empty')} />
            ) : (
              <ul className="divide-y divide-border">
                {docs.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{d.name}</p>
                      {d.ocr && (
                        <p className="text-xs text-muted-foreground">
                          {d.ocr.issuer} · {d.ocr.amountCents ? euros(d.ocr.amountCents) : ''} · {d.ocr.reference}
                        </p>
                      )}
                    </div>
                    <Badge tone="muted">{d.kind}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'timeline' && (
        <Card>
          <CardHeader><CardTitle>{t('nav.timeline')}</CardTitle></CardHeader>
          <CardContent><TimelineFeed propertyId={property.id} /></CardContent>
        </Card>
      )}
    </div>
  );
}

function ComplianceBadge({ until }: { until?: string }) {
  const { t } = useI18n();
  if (!until) return <Badge tone="danger">{t('prop.compliance')}: —</Badge>;
  const days = Math.ceil((new Date(until).getTime() - Date.now()) / 86_400_000);
  if (days < 0) return <Badge tone="danger">expired</Badge>;
  if (days <= 60) return <Badge tone="warning">{days}d</Badge>;
  return <Badge tone="success">{formatDate(until)}</Badge>;
}
