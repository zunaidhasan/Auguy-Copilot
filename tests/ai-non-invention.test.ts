import { describe, expect, it } from 'vitest';
import { enforceGrounding, isGrounded, NO_DATA_RESPONSE } from '@/lib/ai-guard';
import { composeGroundedAnswer, composeWeeklyBrief, portfolioStats, searchPortfolio } from '@/lib/ai-engine';
import { detectAnomalies } from '@/lib/analytics';
import type { AiMessage, FinanceEntry, Property } from '@/types';

const prop = (over: Partial<Property> = {}): Property => ({
  id: 'p1', organizationId: 'org', clientId: 'c', name: 'Résidence Test',
  address: 'Rue 1', city: 'Bruxelles', postalCode: '1000', country: 'BE',
  type: 'apartment', surfaceM2: 90, currentValue: 400000, rentalStatus: 'occupied',
  photoUrls: [], createdAt: '2025-01-01T00:00:00Z', updatedAt: '2025-01-01T00:00:00Z',
  ...over,
});

const emptyData = {
  properties: [], projects: [], documents: [], finance: [], timeline: [],
};

describe('AI non-invention guard', () => {
  it('refuses when no records match the question', () => {
    const r = composeGroundedAnswer('What is the color of the moon?', emptyData);
    expect(r.confidence).toBe('no_data');
    expect(r.content).toBe(NO_DATA_RESPONSE);
    expect(r.citations).toHaveLength(0);
  });

  it('downgrades ungrounded drafts to refusal', () => {
    const draft: Pick<AiMessage, 'content' | 'citations' | 'confidence'> = {
      content: 'I think the value is about 2 million, give or take.',
      citations: [],
      confidence: 'uncertain',
    };
    const enforced = enforceGrounding(draft);
    expect(enforced.content).toBe(NO_DATA_RESPONSE);
    expect(enforced.confidence).toBe('no_data');
    expect(isGrounded(enforced)).toBe(false);
  });

  it('keeps grounded answers with citations', () => {
    const enforced = enforceGrounding({
      content: 'Per records: portfolio value 400 000 €.',
      citations: [{ type: 'property', id: 'p1', label: 'Résidence Test' }],
      confidence: 'grounded',
    });
    expect(isGrounded(enforced)).toBe(true);
    expect(enforced.content).not.toBe(NO_DATA_RESPONSE);
  });

  it('answers portfolio stats strictly from records with citations', () => {
    const data = { ...emptyData, properties: [prop({ currentValue: 40_000_000, annualYieldPct: 5.2 })] };
    const r = composeGroundedAnswer('Quelle est la valeur totale du portefeuille ?', data);
    expect(r.confidence).toBe('grounded');
    expect(r.content).toContain('400');
    expect(r.content).toContain('000');
    expect(r.citations.length).toBeGreaterThan(0);
    const stats = portfolioStats(data);
    expect(stats.propertyCount).toBe(1);
    expect(stats.totalValueCents).toBe(40_000_000);
  });

  it('detects spend anomalies only above threshold with peer group', () => {
    const entries: FinanceEntry[] = [
      e('1', 'Chaudière condensation', 3_400_000),
      e('2', 'Chaudière condensation', 3_450_000),
      e('3', 'Chaudière condensation', 6_200_000), // +84% vs median
      e('4', 'Peinture', 1_000_000),
    ];
    const anomalies = detectAnomalies(entries);
    expect(anomalies).toHaveLength(1);
    expect(anomalies[0].entry.id).toBe('3');
    expect(anomalies[0].deviationPct).toBeGreaterThan(30);
  });

  it('flags no anomaly when peer group too small', () => {
    const entries: FinanceEntry[] = [e('1', 'Chaudière', 3_400_000), e('2', 'Chaudière', 9_999_999)];
    expect(detectAnomalies(entries)).toHaveLength(0);
  });

  it('weekly brief surfaces anomalies, expiring certificates and missing docs', () => {
    const brief = composeWeeklyBrief({
      ...emptyData,
      properties: [
        prop({ name: 'A', pebValidUntil: undefined as unknown as string }),
        prop({ id: 'p2', name: 'B', pebValidUntil: new Date(Date.now() - 5 * 86_400_000).toISOString() }),
      ],
      finance: [
        e('1', 'Chaudière condensation', 3_400_000),
        e('2', 'Chaudière condensation', 3_450_000),
        e('3', 'Chaudière condensation', 6_200_000),
      ],
    });
    expect(brief.priorities.length).toBeGreaterThan(0);
    expect(brief.missingDocs.some((m) => m.includes('A'))).toBe(true);
    expect(brief.priorities.some((p) => p.severity === 'critical')).toBe(true);
  });
});

describe('Unified search', () => {
  it('finds properties, projects and documents; returns [] for empty query', () => {
    const data = {
      properties: [prop({ name: 'Résidence Louise' })],
      projects: [{ id: 'pr1', organizationId: 'org', propertyId: 'p1', title: 'Rénovation Louise', status: 'todo' as const, budgetCents: 0, spentCents: 0, progressPct: 0, partnerIds: [], createdAt: '', updatedAt: '' }],
      documents: [],
      finance: [],
      timeline: [],
      comments: [],
    };
    expect(searchPortfolio('', data)).toHaveLength(0);
    const hits = searchPortfolio('louise', data);
    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(hits[0].type).toBe('property');
  });
});

// helpers
function e(id: string, label: string, amountCents: number): FinanceEntry {
  return {
    id, organizationId: 'org', propertyId: 'p1', type: 'expense',
    label, amountCents, date: '2025-06-01', createdAt: '2025-06-01T00:00:00Z',
  };
}
