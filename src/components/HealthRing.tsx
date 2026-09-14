import { cn } from '@/lib/utils';

export function HealthRing({ score, size = 56, className }: { score: number; size?: number; className?: string }) {
  const radius = (size - 8) / 2;
  const circ = 2 * Math.PI * radius;
  const offset = circ * (1 - Math.min(100, Math.max(0, score)) / 100);

  const tone =
    score >= 80 ? 'stroke-success' : score >= 65 ? 'stroke-gold' : score >= 50 ? 'stroke-warning' : 'stroke-danger';
  const textTone =
    score >= 80 ? 'text-success' : score >= 65 ? 'text-gold' : score >= 50 ? 'text-warning' : 'text-danger';

  return (
    <div className={cn('relative inline-flex items-center justify-center', className)} title={`Health score ${score}/100`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} className="stroke-border" strokeWidth={5} fill="none" />
        <circle
          cx={size / 2} cy={size / 2} r={radius}
          className={cn(tone, 'transition-[stroke-dashoffset] duration-700')}
          strokeWidth={5} fill="none" strokeLinecap="round"
          strokeDasharray={circ} strokeDashoffset={offset}
        />
      </svg>
      <span className={cn('absolute text-sm font-bold', textTone)}>{score}</span>
    </div>
  );
}
