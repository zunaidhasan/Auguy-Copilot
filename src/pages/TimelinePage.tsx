import { useEffect, useState } from 'react';
import { useData } from '@/api/DataProviderContext';
import { useI18n } from '@/i18n/I18nProvider';
import { TimelineFeed } from '@/components/TimelineFeed';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/input';
import type { Property } from '@/types';

export default function TimelinePage() {
  const { t } = useI18n();
  const data = useData();
  const [props, setProps] = useState<Property[]>([]);
  const [propertyId, setPropertyId] = useState('');

  useEffect(() => {
    void data.listProperties().then(setProps);
  }, [data]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">{t('tl.title')}</h1>
      <p className="text-sm text-muted-foreground">{t('tl.immutable')}</p>

      <Select value={propertyId} onChange={(e) => setPropertyId(e.target.value)} className="max-w-xs">
        <option value="">— {t('prop.title')} —</option>
        {props.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </Select>

      <Card>
        <CardContent className="p-5">
          <TimelineFeed propertyId={propertyId || undefined} limit={80} />
        </CardContent>
      </Card>
    </div>
  );
}
