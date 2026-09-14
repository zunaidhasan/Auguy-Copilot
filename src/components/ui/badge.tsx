import * as React from 'react';
import { cn } from '@/lib/utils';

type Tone = 'default' | 'gold' | 'success' | 'warning' | 'danger' | 'muted';

const TONES: Record<Tone, string> = {
  default: 'bg-muted text-muted-foreground',
  gold: 'bg-gold-soft text-gold',
  success: 'bg-success/15 text-success',
  warning: 'bg-warning/15 text-warning',
  danger: 'bg-danger/15 text-danger',
  muted: 'bg-muted/60 text-muted-foreground',
};

export function Badge({ className, tone = 'default', ...props }: React.HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', TONES[tone], className)}
      {...props}
    />
  );
}
