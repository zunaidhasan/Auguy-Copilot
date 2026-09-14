import { useEffect, useState } from 'react';
import { useData } from '@/api/DataProviderContext';
import { useI18n } from '@/i18n/I18nProvider';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton, EmptyState } from '@/components/ui/skeleton';
import { initials } from '@/lib/utils';
import type { AppUser, Project } from '@/types';

export default function Partners() {
  const { t } = useI18n();
  const data = useData();
  const [partners, setPartners] = useState<AppUser[] | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);

  useEffect(() => {
    void data.listUsers().then((us) => setPartners(us.filter((u) => u.role === 'partner')));
    void data.listProjects().then(setProjects);
  }, [data]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('partner.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('partner.assignments')} — minimal partner infrastructure (V1)</p>
      </div>

      {!partners && <Skeleton className="h-40 w-full" />}
      {partners && partners.length === 0 && <EmptyState title={t('partner.empty')} />}

      <div className="grid gap-3 sm:grid-cols-2">
        {partners?.map((p) => {
          const assigned = projects.filter((pr) => pr.partnerIds.includes(p.id) && pr.status !== 'done');
          return (
            <Card key={p.id}>
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gold-soft text-sm font-bold text-gold">
                    {initials(p.fullName)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{p.fullName}</p>
                    <p className="truncate text-xs text-muted-foreground">{p.email}</p>
                  </div>
                </div>
                <div className="mt-3">
                  <p className="mb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">{t('partner.assignments')}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {assigned.length === 0 && <span className="text-xs text-muted-foreground">{t('common.empty')}</span>}
                    {assigned.map((pr) => <Badge key={pr.id} tone="gold">{pr.title}</Badge>)}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
