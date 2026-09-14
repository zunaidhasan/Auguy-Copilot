import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera, CheckCircle2, ListChecks, Mic, Square, Upload, WifiOff,
} from 'lucide-react';
import { useData } from '@/api/DataProviderContext';
import { useAuth } from '@/auth/AuthProvider';
import { useI18n } from '@/i18n/I18nProvider';
import { useOnlineStatus } from '@/hooks/useRealtime';
import { enqueue, flushQueue, queueSize } from '@/lib/offline-queue';
import { cn, formatDate } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton, EmptyState } from '@/components/ui/skeleton';
import type { Mission } from '@/types';

export default function Missions() {
  const { t } = useI18n();
  const { session } = useAuth();
  const data = useData();
  const online = useOnlineStatus();

  const [missions, setMissions] = useState<Mission[] | null>(null);
  const [active, setActive] = useState<Mission | null>(null);
  const [pending, setPending] = useState(0);

  const load = useCallback(() => {
    void data.listMyMissions().then(setMissions);
  }, [data]);

  useEffect(load, [load]);

  // Offline queue: flush on reconnect + size indicator
  useEffect(() => {
    setPending(queueSize());
    if (online) {
      void flushQueue(async (action) => {
        const photo = action.kind === 'photo' ? action.localDataUrl : undefined;
        const comment = action.kind === 'complete' ? action.comment : undefined;
        await data.completeMission(action.missionId, photo, comment);
      }).then(({ remaining }) => setPending(remaining));
    }
  }, [online, data]);

  const openMissions = missions?.filter((m) => m.status !== 'completed') ?? [];
  const done = missions?.filter((m) => m.status === 'completed') ?? [];

  if (active) {
    return <MissionFlow mission={active} onDone={() => { setActive(null); load(); }} onClose={() => setActive(null)} />;
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">{t('mission.title')}</h1>
        {pending > 0 && <Badge tone="warning"><WifiOff className="h-3 w-3" /> {pending}</Badge>}
      </div>
      <p className="text-sm text-muted-foreground">
        {session?.user.fullName} — photo + voix + terminé en moins de 30 secondes.
      </p>

      {!missions && <Skeleton className="h-48 w-full" />}
      {missions && openMissions.length === 0 && done.length === 0 && (
        <EmptyState icon={<ListChecks className="h-8 w-8 text-muted-foreground" />} title={t('common.empty')} />
      )}

      <div className="space-y-2">
        {openMissions.map((m) => (
          <Card key={m.id} className="transition-colors hover:border-gold/40">
            <CardContent className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate font-medium">{m.title}</p>
                <p className="text-xs text-muted-foreground">{formatDate(m.scheduledFor)}</p>
              </div>
              <Button onClick={() => setActive(m)}>{t('mission.start')}</Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {done.length > 0 && (
        <>
          <h2 className="pt-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t('mission.completed')}</h2>
          <div className="space-y-2 opacity-60">
            {done.map((m) => (
              <Card key={m.id}>
                <CardContent className="flex items-center gap-3 p-3">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                  <div className="min-w-0">
                    <p className="truncate text-sm">{m.title}</p>
                    <p className="text-xs text-muted-foreground">{formatDate(m.completedAt)}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
}

/**
 * The radical 3-step flow: capture → speak → done.
 * No keyboard required; voice auto-transcribed (Web Speech API when available,
 * graceful fallback to typed note); offline actions are queued and synced later.
 */
function MissionFlow({ mission, onDone, onClose }: { mission: Mission; onDone: () => void; onClose: () => void }) {
  const { t } = useI18n();
  const data = useData();
  const online = useOnlineStatus();

  const [photo, setPhoto] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [queued, setQueued] = useState(false);
  const [stage, setStage] = useState<1 | 2 | 3>(1);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const startRecognition = () => {
    const w = window as unknown as Record<string, unknown>;
    const SR = (w.SpeechRecognition ?? w.webkitSpeechRecognition) as
      | (new () => SpeechRecognitionLike)
      | undefined;

    if (!SR) { setRecording(true); return; } // unsupported: manual note fallback below
    const rec: SpeechRecognitionLike = new SR();
    rec.lang = 'fr-BE';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (e) => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript + ' ';
      setComment(text.trim());
    };
    rec.onend = () => setRecording(false);
    recognitionRef.current = rec;
    rec.start();
    setRecording(true);
  };

  const stopRecognition = () => {
    recognitionRef.current?.stop();
    setRecording(false);
    setTranscribing(true);
    setTimeout(() => setTranscribing(false), 400); // transcript already local
  };

  const capture = () => {
    document.getElementById('mission-camera-input')?.click();
  };

  const onPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // Compress locally via canvas before attach (<10s upload target on poor networks)
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 1280;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
        setPhoto(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  const queueAll = () => {
    enqueue({ kind: 'photo', missionId: mission.id, localDataUrl: photo ?? '' });
    if (comment) enqueue({ kind: 'complete', missionId: mission.id, comment });
    setQueued(true);
  };

  const submit = async () => {
    setSubmitting(true);
    if (!online) {
      queueAll();
      setCompleted(true);
      setSubmitting(false);
      setTimeout(onDone, 900);
      return;
    }
    try {
      await data.completeMission(mission.id, photo ?? undefined, comment || undefined);
      setCompleted(true);
      setTimeout(onDone, 700);
    } catch {
      queueAll();
      setCompleted(true);
      setTimeout(onDone, 900);
    } finally {
      setSubmitting(false);
    }
  };

  if (completed) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center justify-center gap-4 py-24 text-center">
        <CheckCircle2 className="h-16 w-16 text-success" />
        <p className="text-xl font-semibold">{queued ? t('mission.queued') : t('mission.completed')}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-5">
      <button onClick={onClose} className="text-sm text-muted-foreground">← {t('common.back')}</button>
      <h1 className="text-xl font-bold leading-snug">{mission.title}</h1>

      {/* Progress steps */}
      <div className="flex items-center gap-2">
        {[1, 2, 3].map((s) => (
          <div key={s} className={cn('h-1.5 flex-1 rounded-full', stage >= s ? 'bg-gold' : 'bg-muted')} />
        ))}
      </div>

      {/* Step 1: photo */}
      {stage === 1 && (
        <div className="space-y-4">
          <input id="mission-camera-input" type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
          <button
            onClick={capture}
            className="flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-gold/50 bg-gold-soft/20 transition-colors active:scale-[0.99]"
          >
            {photo ? (
              <img src={photo} alt="capture" className="h-full w-full rounded-xl object-cover" />
            ) : (
              <>
                <Camera className="h-12 w-12 text-gold" />
                <span className="font-medium">{t('mission.capture')}</span>
              </>
            )}
          </button>
          <Button size="lg" className="w-full" disabled={!photo} onClick={() => setStage(2)}>
            {t('common.confirm')}
          </Button>
        </div>
      )}

      {/* Step 2: voice */}
      {stage === 2 && (
        <div className="space-y-4">
          <button
            onClick={recording ? stopRecognition : startRecognition}
            className={cn(
              'flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 transition-all active:scale-[0.99]',
              recording ? 'border-danger bg-danger/10' : 'border-gold/50 bg-gold-soft/20',
            )}
          >
            {recording ? <Square className="h-12 w-12 text-danger" /> : <Mic className="h-12 w-12 text-gold" />}
            <span className="font-medium">{recording ? t('mission.recording') : t('mission.comment')}</span>
            {(recording || transcribing) && (
              <span className="text-xs text-muted-foreground">{transcribing ? t('mission.transcribing') : '…'}</span>
            )}
          </button>
          {comment && <p className="rounded-lg border border-border bg-card p-3 text-sm">{comment}</p>}
          {!('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) && (
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Note (dictée non supportée sur cet appareil)"
              className="min-h-20 w-full rounded-md border border-input bg-background p-3 text-sm"
            />
          )}
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setStage(1)}>{t('common.back')}</Button>
            <Button className="flex-1" onClick={() => setStage(3)}>{t('common.confirm')}</Button>
          </div>
        </div>
      )}

      {/* Step 3: confirm */}
      {stage === 3 && (
        <div className="space-y-4">
          {photo && <img src={photo} alt="capture" className="w-full rounded-xl border border-border object-cover" />}
          {comment && <p className="rounded-lg border border-border bg-card p-3 text-sm">“{comment}”</p>}
          <Button size="lg" className="w-full" disabled={submitting} onClick={() => void submit()}>
            <Upload className="h-4 w-4" />
            {submitting ? t('mission.uploading') : !online ? t('mission.queued') : t('mission.complete')}
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => setStage(2)}>{t('common.back')}</Button>
        </div>
      )}
    </div>
  );
}
