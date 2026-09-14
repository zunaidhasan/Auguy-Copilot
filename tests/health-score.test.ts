import { describe, expect, it } from 'vitest';
import { computeHealthScore } from '@/lib/health-score';
import type { Property } from '@/types';

const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const past = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

const base: Property = {
  id: 'p1', organizationId: 'org', clientId: 'c1', name: 'Test', address: 'A', city: 'B',
  postalCode: '1000', country: 'BE', type: 'apartment', surfaceM2: 80, currentValue: 300000,
  rentalStatus: 'occupied', photoUrls: [], createdAt: past(10), updatedAt: past(1),
};

describe('Property Health Score', () => {
  it('scores a fully compliant, occupied, high-yield property as excellent', () => {
    const s = computeHealthScore({
      ...base,
      pebValidUntil: future(400),
      electricalCertValidUntil: future(300),
      insuranceValidUntil: future(300),
      monthlyRent: 120000, monthlyCharges: 15000,
      annualYieldPct: 5.5, notes: 'ok', photoUrls: ['x'],
    });
    expect(s.total).toBeGreaterThanOrEqual(80);
    expect(s.grade).toBe('excellent');
    expect(s.breakdown.every((b) => b.passed)).toBe(true);
  });

  it('penalizes expired certificates heavily', () => {
    const good = computeHealthScore({
      ...base,
      pebValidUntil: future(400), electricalCertValidUntil: future(300),
      insuranceValidUntil: future(300), monthlyRent: 120000, monthlyCharges: 15000,
      annualYieldPct: 5.5,
    });
    const bad = computeHealthScore({
      ...good && base,
      pebValidUntil: past(10),
      electricalCertValidUntil: past(5),
      insuranceValidUntil: past(2),
      monthlyRent: 120000, monthlyCharges: 15000, annualYieldPct: 5.5,
    });
    expect(bad.total).toBeLessThan(good.total);
    expect(bad.breakdown.find((b) => b.criterion === 'peb')?.passed).toBe(false);
  });

  it('treats certificates expiring within 90 days as partial', () => {
    const s = computeHealthScore({ ...base, pebValidUntil: future(45) });
    const peb = s.breakdown.find((b) => b.criterion === 'peb')!;
    expect(peb.score).toBe(0.5);
    expect(peb.passed).toBe(false);
  });

  it('rewards vacancy detection via occupancy criterion', () => {
    const occupied = computeHealthScore({ ...base });
    const vacant = computeHealthScore({ ...base, rentalStatus: 'vacant' });
    expect(vacant.total).toBeLessThan(occupied.total);
  });

  it('is deterministic and bounded 0..100', () => {
    const p = { ...base, annualYieldPct: 2 } as Property;
    const a = computeHealthScore(p);
    const b = computeHealthScore(p);
    expect(a).toEqual(b);
    expect(a.total).toBeGreaterThanOrEqual(0);
    expect(a.total).toBeLessThanOrEqual(100);
  });
});
