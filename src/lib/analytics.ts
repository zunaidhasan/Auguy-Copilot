import type { DocumentRecord, FinanceEntry, Property, Project, Task, TimelineEvent } from '@/types';
import { median } from '@/lib/utils';

export type SpendAnomaly = {
  entry: FinanceEntry;
  peerMedianCents: number;
  deviationPct: number;
  reason: string;
};

/**
 * Anomaly detection (V1): invoice/expense more than 30% above the median of
 * comparable entries (same currency-agnostic cents domain, per label-family).
 * Pure function — unit-tested and reused by weekly brief + AI context.
 */
export function detectAnomalies(entries: FinanceEntry[], thresholdPct = 30): SpendAnomaly[] {
  const expenses = entries.filter((e) => e.type === 'expense');
  const anomalies: SpendAnomaly[] = [];

  // Group by normalized label family (first two words).
  const groups = new Map<string, FinanceEntry[]>();
  for (const e of expenses) {
    const family = e.label.toLowerCase().split(/\s+/).slice(0, 2).join(' ');
    const list = groups.get(family) ?? [];
    list.push(e);
    groups.set(family, list);
  }

  for (const [family, list] of groups) {
    if (list.length < 3) continue; // need a comparable peer group
    const amounts = list.map((e) => e.amountCents);
    const med = median(amounts);
    if (med <= 0) continue;
    for (const e of list) {
      const dev = ((e.amountCents - med) / med) * 100;
      if (dev > thresholdPct) {
        anomalies.push({
          entry: e,
          peerMedianCents: med,
          deviationPct: Math.round(dev),
          reason: `${e.label} is ${Math.round(dev)}% above the median for similar expenses ("${family}")`,
        });
      }
    }
  }

  return anomalies.sort((a, b) => b.deviationPct - a.deviationPct);
}

/** Fire events when anomalies are found (event-driven side effects live in the caller). */
export function anomalyAlerts(anomalies: SpendAnomaly[]): TimelineEvent['title'][] {
  return anomalies.map((a) => a.reason);
}

export type DeadlineAlert = {
  propertyId: string;
  propertyName: string;
  kind: 'peb' | 'electrical' | 'insurance';
  dueDate: string;
  daysLeft: number;
};

/** Compliance deadline alerts across the portfolio (PEB, electrical, insurance). */
export function complianceDeadlines(properties: Property[], withinDays = 60): DeadlineAlert[] {
  const alerts: DeadlineAlert[] = [];
  const today = Date.now();

  const check = (
    p: Property,
    kind: DeadlineAlert['kind'],
    iso: string | undefined,
    label: string,
  ) => {
    if (!iso) return;
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) return;
    const days = Math.ceil((t - today) / 86_400_000);
    if (days <= withinDays) {
      alerts.push({
        propertyId: p.id,
        propertyName: p.name,
        kind,
        dueDate: iso,
        daysLeft: days,
        ...({ label } as object),
      } as DeadlineAlert & { label: string });
    }
  };

  for (const p of properties) {
    check(p, 'peb', p.pebValidUntil, 'PEB');
    check(p, 'electrical', p.electricalCertValidUntil, 'Electrical');
    check(p, 'insurance', p.insuranceValidUntil, 'Insurance');
  }
  return alerts.sort((a, b) => a.daysLeft - b.daysLeft);
}

export type ProjectRisk = { project: Project; reason: string };

/** Overdue / stagnant project risks for the dashboard. */
export function projectRisks(
  projects: Project[],
  tasks: Task[],
  docs: DocumentRecord[] = [],
  now = Date.now(),
): ProjectRisk[] {
  const risks: ProjectRisk[] = [];
  for (const pr of projects) {
    if (pr.status === 'done') continue;
    const open = tasks.filter((t) => t.projectId === pr.id && !t.done).length;
    if (pr.dueDate && new Date(pr.dueDate).getTime() < now) {
      risks.push({ project: pr, reason: `Overdue (${open} open tasks)` });
    } else if (pr.budgetCents > 0 && pr.spentCents > pr.budgetCents) {
      risks.push({ project: pr, reason: 'Budget exceeded' });
    }
  }
  return risks;
}
