import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function KpiCard({ label, value, icon, sub, loading, tone = 'gold' }: {
  label: string;
  value: string;
  icon?: ReactNode;
  sub?: string;
  loading?: boolean;
  tone?: 'gold' | 'success' | 'warning' | 'danger';
}) {
  const toneCls = {
    gold: 'bg-gold-soft text-gold',
    success: 'bg-success/15 text-success',
    warning: 'bg-warning/15 text-warning',
    danger: 'bg-danger/15 text-danger',
  }[tone];

  return (
    <Card className="card-hover p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">{label}</p>
          {loading ? (
            <Skeleton className="mt-2 h-8 w-24" />
          ) : (
            <p className="mt-1.5 truncate text-2xl font-bold tracking-tight">{value}</p>
          )}
          {sub && !loading ? <p className="mt-1 text-xs text-muted-foreground">{sub}</p> : null}
        </div>
        {icon ? <div className={`rounded-xl p-2.5 ${toneCls}`}>{icon}</div> : null}
      </div>
    </Card>
  );
}
