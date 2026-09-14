import { useEffect, useState } from 'react';
import type { TimelineEvent } from '@/types';
import { formatDateTime } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/skeleton';
import { useI18n } from '@/i18n/I18nProvider';
import { useData } from '@/api/DataProviderContext';
import {
  AlertTriangle, Camera, FileText, FlaskConical, Hammer, Home,
  MessageSquare, Sparkles, Wallet,
} from 'lucide-react';

const ICONS: Record<string, React.ReactNode> = {
  property_created: <Home className="h-4 w-4" />,
  project_created: <Hammer className="h-4 w-4" />,
  project_status_changed: <Hammer className="h-4 w-4" />,
  task_completed: <Hammer className="h-4 w-4" />,
  mission_completed: <Camera className="h-4 w-4" />,
  document_added: <FileText className="h-4 w-4" />,
  comment_added: <MessageSquare className="h-4 w-4" />,
  finance_added: <Wallet className="h-4 w-4" />,
  report_generated: <FlaskConical className="h-4 w-4" />,
  ai_note: <Sparkles className="h-4 w-4" />,
  alert: <AlertTriangle className="h-4 w-4" />,
};

export function TimelineFeed({ propertyId, projectId, limit = 50 }: {
  propertyId?: string;
  projectId?: string;
  limit?: number;
}) {
  const { t } = useI18n();
  const data = useData();
  const [events, setEvents] = useState<TimelineEvent[] | null>(null);

  useEffect(() => {
    let alive = true;
    data.listTimeline({ propertyId, projectId }).then((rows) => {
      if (alive) setEvents(rows.slice(0, limit));
    });
    // Lightweight polling: auto-update without manual refresh (realtime channel also active in prod).
    const iv = setInterval(() => {
      data.listTimeline({ propertyId, projectId }).then((rows) => {
        if (alive) setEvents(rows.slice(0, limit));
        }
      );
    }, 15_000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [data, propertyId, projectId, limit]);

  if (!events) return <Skeleton className="h-40 w-full" />;

  if (events.length === 0) return <EmptyState title={t('tl.empty')} />;

  return (
    <ol className="relative space-y-4 border-l border-border pl-5">
      {events.map((e) => (
        <li key={e.id} className="relative animate-fade-up">
          <span className="absolute -left-[27px] flex h-5 w-5 items-center justify-center rounded-full border border-border bg-card text-gold">
            {ICONS[e.type] ?? <FileText className="h-3 w-3" />}
          </span>
          <div className="flex flex-wrap items-baseline gap-x-2">
            <p className="text-sm font-medium">{e.title}</p>
            <span className="text-xs text-muted-foreground">{formatDateTime(e.createdAt)}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-2">
            {e.actorName ? <span className="text-xs text-muted-foreground">{e.actorName}</span> : null}
            <Badge tone="muted">{e.type.replace(/_/g, ' ')}</Badge>
          </div>
        </li>
      ))}
    </ol>
  );
}
