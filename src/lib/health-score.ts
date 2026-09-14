import type { HealthScore, Property } from '@/types';

/**
 * Property Health Score — 0..100 from weighted compliance + profitability criteria.
 * Pure & deterministic: unit-tested, and used identically on screen, in reports and by the AI context builder.
 */
export function computeHealthScore(p: Property): HealthScore {
  const today = new Date();

  const daysTo = (isoDate?: string): number | null => {
    if (!isoDate) return null;
    const t = new Date(isoDate).getTime();
    if (Number.isNaN(t)) return null;
    return Math.ceil((t - today.getTime()) / 86_400_000);
  };

  const breakdown: HealthScore['breakdown'] = [];
  const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
  const push = (criterion: string, label: string, weight: number, score: number, passed: boolean) => {
    breakdown.push({ criterion, label, weight, score: clamp01(score), passed });
  };

  // 1. PEB certificate
  const pebDays = daysTo(p.pebValidUntil);
  if (pebDays === null) push('peb', 'PEB missing', 12, 0, false);
  else if (pebDays < 0) push('peb', 'PEB expired', 12, 0, false);
  else if (pebDays <= 90) push('peb', 'PEB expiring soon', 12, 0.5, false);
  else push('peb', 'PEB valid', 12, 1, true);

  // 2. Electrical certificate
  const elDays = daysTo(p.electricalCertValidUntil);
  if (elDays === null) push('electrical', 'Electrical cert missing', 10, 0, false);
  else if (elDays < 0) push('electrical', 'Electrical cert expired', 10, 0, false);
  else if (elDays <= 90) push('electrical', 'Electrical expiring soon', 10, 0.5, false);
  else push('electrical', 'Electrical valid', 10, 1, true);

  // 3. Insurance
  const insDays = daysTo(p.insuranceValidUntil);
  if (insDays === null) push('insurance', 'Insurance missing', 12, 0, false);
  else if (insDays < 0) push('insurance', 'Insurance expired', 12, 0, false);
  else if (insDays <= 90) push('insurance', 'Insurance expiring soon', 12, 0.5, false);
  else push('insurance', 'Insurance valid', 12, 1, true);

  // 4. Occupancy
  if (p.rentalStatus === 'occupied') push('occupancy', 'Occupied', 10, 1, true);
  else if (p.rentalStatus === 'works') push('occupancy', 'In works', 10, 0.5, false);
  else push('occupancy', 'Vacant (income risk)', 10, 0, false);

  // 5. Charges ratio
  if (p.monthlyRent && p.monthlyRent > 0) {
    const ratio = (p.monthlyCharges ?? 0) / p.monthlyRent;
    if (ratio <= 0.3) push('charges', 'Charges under control', 8, 1, true);
    else if (ratio <= 0.5) push('charges', 'Charges elevated', 8, 0.5, false);
    else push('charges', 'Charges > 50% of rent', 8, 0, false);
  } else {
    push('charges', 'Rent unknown', 8, 0.4, false);
  }

  // 6. Yield
  const y = p.annualYieldPct ?? 0;
  if (y >= 5) push('yield', 'Healthy yield', 12, 1, true);
  else if (y >= 3.5) push('yield', 'Moderate yield', 12, 0.6, false);
  else push('yield', 'Low yield', 12, 0.2, false);

  // 7. Data completeness
  const filled = [p.photoUrls?.length > 0, !!p.notes, !!p.monthlyRent].filter(Boolean).length;
  push('data', `${filled}/3 key data points`, 6, filled / 3, filled === 3);

  // 8. Document folder coverage: value + surface known
  const coreKnown = p.currentValue > 0 && p.surfaceM2 > 0;
  push('core', coreKnown ? 'Core data known' : 'Value or surface missing', 8, coreKnown ? 1 : 0, coreKnown);

  const weighted = breakdown.reduce((acc, b) => acc + b.weight * b.score, 0);
  const totalWeight = breakdown.reduce((acc, b) => acc + b.weight, 0);
  const total = Math.round((weighted / totalWeight) * 100);
  const grade =
    total >= 80 ? 'excellent' : total >= 65 ? 'good' : total >= 50 ? 'fair' : total >= 35 ? 'poor' : 'critical';

  return { total, grade, breakdown };
}
