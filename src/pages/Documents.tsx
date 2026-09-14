import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Upload } from 'lucide-react';
import { useData } from '@/api/DataProviderContext';
import { useI18n } from '@/i18n/I18nProvider';
import { useAuth } from '@/auth/AuthProvider';
import { euros, formatDate } from '@/lib/utils';
import { can } from '@/lib/rbac';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Select, Field } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Skeleton, EmptyState } from '@/components/ui/skeleton';
import type { DocumentKind, DocumentRecord, Property } from '@/types';

const KINDS: DocumentKind[] = ['invoice', 'contract', 'certificate', 'insurance', 'photo', 'report', 'plan', 'other'];

export default function Documents() {
  const { t } = useI18n();
  const { session } = useAuth();
  const data = useData();
  const [docs, setDocs] = useState<DocumentRecord[] | null>(null);
  const [props, setProps] = useState<Property[]>([]);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'all' | DocumentKind>('all');
  const [open, setOpen] = useState(false);

  const load = useCallback(() => {
    void data.listDocuments().then(setDocs);
    void data.listProperties().then(setProps);
  }, [data]);

  useEffect(load, [load]);

  const filtered = useMemo(() => {
    if (!docs) return null;
    const needle = q.trim().toLowerCase();
    return docs.filter((d) => {
      if (kind !== 'all' && d.kind !== kind) return false;
      if (!needle) return true;
      return [d.name, d.ocr?.issuer, d.ocr?.reference, d.kind].join(' ').toLowerCase().includes(needle);
    });
  }, [docs, q, kind]);

  const canUpload = can(session?.user, 'document.upload');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t('doc.title')}</h1>
        {canUpload && <Button onClick={() => setOpen(true)}><Upload className="h-4 w-4" /> {t('doc.upload')}</Button>}
      </div>

      <div className="flex flex-wrap gap-2">
        <Input placeholder={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="max-w-40">
          <option value="all">{t('doc.kinds')}: all</option>
          {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
        </Select>
      </div>

      {!filtered && <Skeleton className="h-64 w-full" />}
      {filtered && filtered.length === 0 && (
        <EmptyState icon={<FileText className="h-8 w-8 text-muted-foreground" />} title={t('common.empty')} />
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {filtered?.map((d) => (
          <Card key={d.id} className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <div className="rounded-lg bg-muted p-2"><FileText className="h-5 w-5 text-gold" /></div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{d.name}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(d.createdAt)} · {(d.sizeBytes / 1024).toFixed(0)} KB</p>
                </div>
              </div>
              <Badge tone={d.kind === 'invoice' ? 'gold' : 'muted'}>{d.kind}</Badge>
            </div>
            {d.ocr && (
              <div className="mt-3 rounded-md bg-muted/50 p-2 text-xs">
                <p className="mb-1 font-medium text-gold">{t('doc.ocr')}</p>
                <p className="text-muted-foreground">
                  {[d.ocr.issuer, d.ocr.amountCents ? euros(d.ocr.amountCents) : null, d.ocr.reference].filter(Boolean).join(' · ')}
                </p>
              </div>
            )}
            {d.propertyId && (
              <p className="mt-2 text-xs text-muted-foreground">
                {t('doc.linked')}: <Link className="text-gold hover:underline" to={`/properties/${d.propertyId}`}>{props.find((p) => p.id === d.propertyId)?.name ?? d.propertyId}</Link>
              </p>
            )}
          </Card>
        ))}
      </div>

      <UploadDialog open={open} onClose={() => setOpen(false)} onUploaded={load} properties={props} />
    </div>
  );
}

function UploadDialog({ open, onClose, onUploaded, properties }: {
  open: boolean;
  onClose: () => void;
  onUploaded: () => void;
  properties: Property[];
}) {
  const { t } = useI18n();
  const data = useData();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: '', kind: 'invoice' as DocumentKind, propertyId: '' });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const file = fileRef.current?.files?.[0] ?? null;
    setBusy(true);
    try {
      await data.uploadDocument({
        file,
        name: form.name || file?.name || 'document',
        kind: form.kind,
        propertyId: form.propertyId || undefined,
      });
      onUploaded();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title={t('doc.upload')}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Fichier" hint={t('doc.dropzone')}>
          <input ref={fileRef} type="file" className="w-full rounded-md border border-input bg-background p-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-gold file:px-3 file:py-1.5 file:text-black" />
        </Field>
        <Field label="Nom">
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="(nom du fichier)" />
        </Field>
        <Field label={t('doc.kinds')}>
          <Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as DocumentKind })}>
            {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
          </Select>
        </Field>
        <Field label={t('doc.linked')}>
          <Select value={form.propertyId} onChange={(e) => setForm({ ...form, propertyId: e.target.value })}>
            <option value="">—</option>
            {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? t('doc.processing') : t('doc.upload')}</Button>
      </form>
    </Dialog>
  );
}
