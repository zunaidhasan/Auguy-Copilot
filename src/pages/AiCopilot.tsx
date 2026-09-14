import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Send, Sparkles } from 'lucide-react';
import { useData } from '@/api/DataProviderContext';
import { useI18n } from '@/i18n/I18nProvider';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { AiCitation, AiMessage } from '@/types';

const SUGGESTIONS: { q: string; label: string }[] = [
  { q: 'Quelles sont les factures anormales ?', label: 'Factures anormales' },
  { q: 'Quels certificats arrivent à échéance ?', label: 'Certificats à échéance' },
  { q: 'Quelle est la valeur totale du portefeuille ?', label: 'Valeur du portefeuille' },
  { q: 'Quels chantiers sont en cours ?', label: 'Chantiers en cours' },
];

export default function AiCopilot() {
  const { t } = useI18n();
  const data = useData();
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);

  const send = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    setInput('');
    setBusy(true);
    const userMsg: AiMessage = { id: `u-${Date.now()}`, role: 'user', content: q, createdAt: new Date().toISOString() };
    setMessages((m) => [...m, userMsg]);
    try {
      const { message } = await data.askAi(q);
      setMessages((m) => [...m, message]);
    } catch {
      setMessages((m) => [...m, {
        id: `e-${Date.now()}`, role: 'assistant', content: t('ai.noData'),
        confidence: 'no_data', createdAt: new Date().toISOString(),
      }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex h-[calc(100vh-11rem)] max-w-3xl flex-col space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Sparkles className="h-6 w-6 text-gold" /> {t('ai.title')}
          </h1>
          <p className="text-sm text-muted-foreground">{t('ai.disclaimer')}</p>
        </div>
      </div>

      <Card className="flex min-h-0 flex-1 flex-col">
        <CardContent className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
              <Sparkles className="h-10 w-10 text-gold" />
              <p className="max-w-md text-sm text-muted-foreground">{t('ai.disclaimer')}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s.q}
                    onClick={() => void send(s.q)}
                    className="rounded-lg border border-border px-4 py-2.5 text-sm transition-colors hover:border-gold/50 hover:bg-gold-soft/30"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div key={m.id} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
              <div
                className={cn(
                  'max-w-[85%] rounded-xl px-4 py-2.5 text-sm whitespace-pre-wrap',
                  m.role === 'user'
                    ? 'bg-gold text-black'
                    : m.confidence === 'no_data'
                      ? 'border border-warning/40 bg-warning/10 text-foreground'
                      : 'border border-border bg-muted/40',
                )}
              >
                {m.content}
                {m.role === 'assistant' && m.citations && m.citations.length > 0 && (
                  <div className="mt-3 border-t border-border/60 pt-2">
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t('ai.sources')}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {m.citations.map((c: AiCitation, i: number) => (
                        <CitationChip key={i} citation={c} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}

          {busy && (
            <div className="flex justify-start">
              <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-4 py-2.5">
                <Sparkles className="h-4 w-4 animate-pulse text-gold" />
                <Skeleton className="h-4 w-32" />
              </div>
            </div>
          )}
          <div ref={endRef} />
        </CardContent>

        <div className="border-t border-border p-3">
          <form
            className="flex gap-2"
            onSubmit={(e) => { e.preventDefault(); void send(input); }}
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('ai.placeholder')}
              disabled={busy}
            />
            <Button type="submit" size="icon" disabled={busy || !input.trim()} aria-label={t('ai.send')}>
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}

function CitationChip({ citation }: { citation: AiCitation }) {
  const to = (() => {
    switch (citation.type) {
      case 'property': return `/properties/${citation.id}`;
      case 'project': return `/projects?focus=${citation.id}`;
      case 'document': return '/documents';
      case 'finance': return '/properties';
      default: return '/timeline';
    }
  })();
  return (
    <Link to={to}>
      <Badge tone="gold" className="cursor-pointer hover:brightness-110">
        {citation.type}: {citation.label.length > 28 ? `${citation.label.slice(0, 28)}…` : citation.label}
      </Badge>
    </Link>
  );
}
