import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, FileText, Hammer, MessageSquare, Receipt, Search } from 'lucide-react';
import { useData } from '@/api/DataProviderContext';
import { useI18n } from '@/i18n/I18nProvider';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton, EmptyState } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { SearchHit } from '@/lib/ai-engine';

const ICONS: Record<string, React.ReactNode> = {
  property: <Building2 className="h-4 w-4" />,
  project: <Hammer className="h-4 w-4" />,
  document: <FileText className="h-4 w-4" />,
  invoice: <Receipt className="h-4 w-4" />,
  timeline: <Search className="h-4 w-4" />,
  comment: <MessageSquare className="h-4 w-4" />,
};

export default function SearchPage() {
  const { t } = useI18n();
  const data = useData();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const q = sp.get('q') ?? '';
  const [input, setInput] = useState(q);
  const [hits, setHits] = useState<SearchHit[] | null>(null);

  useEffect(() => {
    setInput(q);
    if (!q.trim()) {
      setHits(null);
      return;
    }
    let alive = true;
    setHits(null);
    const t0 = performance.now();
    data.search(q).then((rows) => {
      if (!alive) return;
      // Performance guard: unified search must resolve <1s; log slow queries in dev.
      const ms = Math.round(performance.now() - t0);
      if (import.meta.env.DEV && ms > 1000) console.warn(`[search] slow query ${ms}ms`);
      setHits(rows);
    });
    return () => { alive = false; };
  }, [q, data]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSp({ q: input });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-bold tracking-tight">{t('search.title')}</h1>

      <form onSubmit={submit} className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('search.placeholder')}
          className="h-12 pl-9 text-base"
        />
      </form>

      {!q && <p className="text-sm text-muted-foreground">{t('search.hint')}</p>}

      {q && !hits && <Skeleton className="h-40 w-full" />}
      {q && hits && hits.length === 0 && <EmptyState title={`0 ${t('search.results')}`} />}

      <div className="space-y-2">
        {hits?.map((h) => (
          <Link key={`${h.type}-${h.id}`} to={h.link}>
            <Card className="flex items-center gap-3 p-3 transition-colors hover:border-gold/40">
              <div className="rounded-md bg-gold-soft p-2 text-gold">{ICONS[h.type] ?? <FileText className="h-4 w-4" />}</div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{h.title}</p>
                {h.subtitle && <p className="truncate text-xs text-muted-foreground">{h.subtitle}</p>}
              </div>
              <Badge tone="muted">{h.type}</Badge>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
