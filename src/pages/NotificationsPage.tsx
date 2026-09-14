import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useData } from '@/api/DataProviderContext';
import { useI18n } from '@/i18n/I18nProvider';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton, EmptyState } from '@/components/ui/skeleton';
import { formatDateTime, cn } from '@/lib/utils';
import type { Notification } from '@/types';

export default function NotificationsPage() {
  const { t } = useI18n();
  const data = useData();
  const navigate = useNavigate();
  const [notifs, setNotifs] = useState<Notification[] | null>(null);

  const load = useCallback(() => {
    void data.listNotifications().then(setNotifs);
  }, [data]);

  useEffect(load, [load]);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">{t('notif.title')}</h1>
        <Button variant="outline" size="sm" onClick={async () => { await data.markAllNotificationsRead(); load(); }}>
          {t('notif.markAll')}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{t('notif.emailNote')}</p>

      {!notifs && <Skeleton className="h-48 w-full" />}
      {notifs && notifs.length === 0 && <EmptyState title={t('notif.empty')} />}

      <div className="space-y-2">
        {notifs?.map((n) => (
          <Card
            key={n.id}
            className={cn('cursor-pointer transition-colors hover:border-gold/40', !n.read && 'border-gold/40 bg-gold-soft/20')}
            onClick={async () => { await data.markNotificationRead(n.id); if (n.link) navigate(n.link); }}
          >
            <CardContent className="flex items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-medium">{n.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>
                <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p>
              </div>
              <Badge tone={n.severity === 'critical' ? 'danger' : n.severity === 'warning' ? 'warning' : 'muted'}>
                {t(`severity.${n.severity}` as never)}
              </Badge>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
