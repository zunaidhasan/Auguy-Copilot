import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, MapPin, Plus } from 'lucide-react';
import { useData } from '@/api/DataProviderContext';
import { useI18n } from '@/i18n/I18nProvider';
import { useAuth } from '@/auth/AuthProvider';
import { computeHealthScore } from '@/lib/health-score';
import { euros } from '@/lib/utils';
import { can } from '@/lib/rbac';
import { propertyCover } from '@/lib/covers';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Select, Field } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Skeleton, EmptyState } from '@/components/ui/skeleton';
import { HealthRing } from '@/components/HealthRing';
import type { Property, PropertyType } from '@/types';

export default function Properties() {
  const { t } = useI18n();
  const data = useData();
  const { session } = useAuth();
  const [props, setProps] = useState<Property[] | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'all' | 'occupied' | 'vacant' | 'works'>('all');
  const [open, setOpen] = useState(false);

  const load = useCallback(() => {
    void data.listProperties().then(setProps);
  }, [data]);

  useEffect(load, [load]);

  const filtered = useMemo(() => {
    if (!props) return null;
    const needle = q.trim().toLowerCase();
    return props.filter((p) => {
      if (status !== 'all' && p.rentalStatus !== status) return false;
      if (!needle) return true;
      return [p.name, p.address, p.city, p.pebScore ?? '', p.notes ?? ''].join(' ').toLowerCase().includes(needle);
    });
  }, [props, q, status]);

  const canCreate = can(session?.user, 'property.create');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('prop.title')}</h1>
          <p className="text-sm text-muted-foreground">
            {filtered?.length ?? 0} {t('prop.count')} · <span className="text-gold">{t('prop.health')}</span> at a glance
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> {t('prop.new')}
          </Button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Input placeholder={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="max-w-40">
          <option value="all">{t('prop.tenant')}: all</option>
          <option value="occupied">occupied</option>
          <option value="vacant">vacant</option>
          <option value="works">works</option>
        </Select>
      </div>

      {!filtered && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}
        </div>
      )}

      {filtered && filtered.length === 0 && (
        <EmptyState icon={<Building2 className="h-8 w-8 text-muted-foreground" />} title={t('common.empty')} />
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filtered?.map((p, idx) => {
          const hs = computeHealthScore(p);
          return (
            <Link key={p.id} to={`/properties/${p.id}`} className="group block animate-fade-up" style={{ animationDelay: `${idx * 40}ms` }}>
              <Card className="card-hover h-full overflow-hidden rounded-xl">
                {/* Generated cover */}
                <div className="relative h-32 overflow-hidden">
                  <img
                    src={propertyCover(p.id + p.name)}
                    alt=""
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/50 to-transparent" />
                  <div className="absolute bottom-2 left-3 flex items-center gap-1.5 text-xs font-medium text-white/90">
                    <MapPin className="h-3 w-3" /> {p.city}
                  </div>
                  <div className="absolute right-2 top-2">
                    <Badge tone={p.rentalStatus === 'occupied' ? 'success' : p.rentalStatus === 'vacant' ? 'warning' : 'muted'} className="bg-black/50 text-white backdrop-blur">
                      {p.rentalStatus}
                    </Badge>
                  </div>
                </div>

                <CardContent className="pt-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold leading-snug">{p.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{p.address}</p>
                    </div>
                    <HealthRing score={hs.total} />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <Badge tone="gold">{euros(p.currentValue)}</Badge>
                    <Badge tone="muted">{p.type}</Badge>
                    {p.pebScore && (
                      <Badge tone={['A', 'B'].includes(p.pebScore) ? 'success' : ['C', 'D'].includes(p.pebScore) ? 'gold' : 'warning'}>
                        PEB {p.pebScore}
                      </Badge>
                    )}
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      <NewPropertyDialog open={open} onClose={() => setOpen(false)} onCreated={load} />
    </div>
  );
}

function NewPropertyDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const { t } = useI18n();
  const data = useData();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: '', address: '', city: '', postalCode: '', type: 'apartment' as PropertyType,
    surfaceM2: '', currentValue: '', monthlyRent: '', pebScore: '',
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await data.createProperty({
        name: form.name,
        address: form.address,
        city: form.city,
        postalCode: form.postalCode,
        type: form.type,
        surfaceM2: Number(form.surfaceM2) || 0,
        currentValue: Math.round((Number(form.currentValue) || 0) * 100),
        monthlyRent: form.monthlyRent ? Math.round(Number(form.monthlyRent) * 100) : undefined,
        pebScore: form.pebScore || undefined,
      });
      onCreated();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title={t('prop.new')}>
      <form onSubmit={submit} className="space-y-3">
        <Field label={t('prop.name')}>
          <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('prop.address')}>
            <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </Field>
          <Field label={t('prop.city')}>
            <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('prop.postal')}>
            <Input value={form.postalCode} onChange={(e) => setForm({ ...form, postalCode: e.target.value })} />
          </Field>
          <Field label={t('prop.type')}>
            <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as PropertyType })}>
              <option value="apartment">apartment</option>
              <option value="house">house</option>
              <option value="building">building</option>
              <option value="commercial">commercial</option>
              <option value="land">land</option>
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="m²">
            <Input type="number" min="0" value={form.surfaceM2} onChange={(e) => setForm({ ...form, surfaceM2: e.target.value })} />
          </Field>
          <Field label="€">
            <Input type="number" min="0" value={form.currentValue} onChange={(e) => setForm({ ...form, currentValue: e.target.value })} />
          </Field>
          <Field label="PEB (A–G)">
            <Input maxLength={1} value={form.pebScore} onChange={(e) => setForm({ ...form, pebScore: e.target.value.toUpperCase() })} />
          </Field>
        </div>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? t('common.loading') : t('common.create')}</Button>
      </form>
    </Dialog>
  );
}
