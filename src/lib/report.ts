import type { DocumentRecord, FinanceEntry, HealthScore, Property, Project, Report, TimelineEvent } from '@/types';
import { nowIso, uid, euros, formatDate } from '@/lib/utils';
import { computeHealthScore } from '@/lib/health-score';
import { detectAnomalies } from '@/lib/analytics';

export type ReportInput = {
  properties: Property[];
  projects: Project[];
  finance: FinanceEntry[];
  documents: DocumentRecord[];
  timeline: TimelineEvent[];
  generatedById: string;
  organizationId: string;
  propertyId?: string;
  title?: string;
  periodDays?: number;
};

/**
 * Build a structured report from system records only.
 * Used by the demo provider; the production path calls the `generate-report`
 * Edge Function which uses the same metric computations via shared SQL views.
 */
export function buildReport(input: ReportInput): Report {
  const periodDays = input.periodDays ?? 30;
  const periodStart = new Date(Date.now() - periodDays * 86_400_000).toISOString();
  const periodEnd = nowIso();

  const props = input.propertyId ? input.properties.filter((p) => p.id === input.propertyId) : input.properties;
  const projects = input.projects.filter((pr) => props.some((p) => p.id === pr.propertyId));
  const finance = input.finance.filter((f) => props.some((p) => p.id === f.propertyId) && new Date(f.date) >= new Date(periodStart));

  const income = finance.filter((f) => f.type === 'income').reduce((a, f) => a + f.amountCents, 0);
  const expense = finance.filter((f) => f.type === 'expense').reduce((a, f) => a + f.amountCents, 0);
  const occupied = props.filter((p) => p.rentalStatus === 'occupied').length;
  const healthScores = props.map((p) => computeHealthScore(p).total);
  const avgHealth = healthScores.length ? Math.round(healthScores.reduce((a, b) => a + b, 0) / healthScores.length) : 0;

  const anomalies = detectAnomalies(input.finance);

  const aiHighlights: string[] = [];
  for (const a of anomalies.slice(0, 2)) {
    aiHighlights.push(`${a.entry.label} — ${a.deviationPct}% above median of comparable expenses (${euros(a.peerMedianCents)}).`);
  }
  for (const p of props) {
    const hs = computeHealthScore(p);
    if (hs.total < 50) aiHighlights.push(`${p.name}: health score ${hs.total}/100 — review compliance items.`);
  }
  for (const pr of projects.filter((p) => p.status !== 'done')) {
    if (pr.dueDate && new Date(pr.dueDate).getTime() < Date.now()) {
      aiHighlights.push(`${pr.title}: past due date — reschedule or close.`);
    }
  }
  if (aiHighlights.length === 0) {
    aiHighlights.push('No anomalies or at-risk items detected this period.');
  }

  const title =
    input.title ??
    (props.length === 1 ? `Report — ${props[0].name}` : `Portfolio report — ${props.length} properties`);

  return {
    id: uid('rep'),
    organizationId: input.organizationId,
    propertyId: input.propertyId,
    title,
    periodStart,
    periodEnd,
    generatedById: input.generatedById,
    generatedAt: periodEnd,
    summary:
      `${props.length} property(ies). Active projects: ${projects.filter((p) => p.status !== 'done').length}. ` +
      `Income: ${euros(income)}, expenses: ${euros(expense)} over ${periodDays} days. ` +
      `Average health score: ${avgHealth}/100.`,
    aiHighlights,
    metrics: {
      properties: props.length,
      activeProjects: projects.filter((p) => p.status !== 'done').length,
      totalIncomeCents: income,
      totalExpenseCents: expense,
      occupancyPct: props.length ? Math.round((occupied / props.length) * 100) : 0,
      healthScore: avgHealth,
    },
  };
}

/** Render a Report + context into printable HTML (browser "Save as PDF", identical to on-screen view). */
export function renderReportHtml(
  report: Report,
  ctx: {
    orgName: string;
    properties: Property[];
    projects: Project[];
    timeline: TimelineEvent[];
    health?: HealthScore;
  },
): string {
  const prop = report.propertyId ? ctx.properties.find((p) => p.id === report.propertyId) : undefined;
  const projects = report.propertyId ? ctx.projects.filter((p) => p.propertyId === report.propertyId) : ctx.projects;

  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8"/>
<title>${esc(report.title)}</title>
<style>
  body { font-family: -apple-system, 'Segoe UI', Roboto, sans-serif; color: #111; max-width: 800px; margin: 40px auto; padding: 0 24px; }
  h1 { font-size: 26px; margin-bottom: 4px; }
  .org { color: #b98a00; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; font-size: 12px; }
  .meta { color: #666; font-size: 13px; margin-bottom: 24px; }
  .card { border: 1px solid #e5e5e5; border-radius: 12px; padding: 16px 20px; margin-bottom: 16px; page-break-inside: avoid; }
  .kpi { display: flex; gap: 24px; flex-wrap: wrap; }
  .kpi div { min-width: 140px; }
  .kpi .v { font-size: 22px; font-weight: 700; }
  .kpi .l { font-size: 11px; text-transform: uppercase; color: #777; letter-spacing: .05em; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  td, th { text-align: left; padding: 6px 8px; border-bottom: 1px solid #eee; }
  .hl { margin: 6px 0; }
  .footer { margin-top: 32px; color: #999; font-size: 11px; border-top: 1px solid #eee; padding-top: 12px; }
</style>
</head>
<body>
  <div class="org">${esc(ctx.orgName)}</div>
  <h1>${esc(report.title)}</h1>
  <div class="meta">Period ${formatDate(report.periodStart)} → ${formatDate(report.periodEnd)} · Generated ${formatDate(report.generatedAt)}</div>

  <div class="card kpi">
    <div><div class="v">${report.metrics.properties ?? '—'}</div><div class="l">Properties</div></div>
    <div><div class="v">${report.metrics.activeProjects ?? '—'}</div><div class="l">Active projects</div></div>
    <div><div class="v">${euros(report.metrics.totalIncomeCents ?? 0)}</div><div class="l">Income</div></div>
    <div><div class="v">${euros(report.metrics.totalExpenseCents ?? 0)}</div><div class="l">Expenses</div></div>
    <div><div class="v">${report.metrics.occupancyPct ?? 0}%</div><div class="l">Occupancy</div></div>
    <div><div class="v">${report.metrics.healthScore ?? '—'}/100</div><div class="l">Health score</div></div>
  </div>

  ${prop ? `<div class="card"><h2>${esc(prop.name)}</h2>
    <table>
      <tr><th>Address</th><td>${esc(prop.address)}, ${esc(prop.postalCode)} ${esc(prop.city)}, ${esc(prop.country)}</td></tr>
      <tr><th>Type / Surface</th><td>${esc(prop.type)} — ${prop.surfaceM2} m²</td></tr>
      <tr><th>Value</th><td>${euros(prop.currentValue)}</td></tr>
      <tr><th>Rent / Charges</th><td>${prop.monthlyRent ? euros(prop.monthlyRent) : '—'} / ${prop.monthlyCharges ? euros(prop.monthlyCharges) : '—'}</td></tr>
      <tr><th>Yield</th><td>${prop.annualYieldPct ?? '—'}%</td></tr>
      <tr><th>PEB</th><td>${esc(prop.pebScore ?? '—')} (valid until ${formatDate(prop.pebValidUntil)})</td></tr>
      <tr><th>Occupancy</th><td>${esc(prop.rentalStatus)}</td></tr>
    </table></div>` : ''}

  <div class="card"><h2>AI highlights</h2>
    ${report.aiHighlights.map((h) => `<p class="hl">• ${esc(h)}</p>`).join('')}
  </div>

  <div class="card"><h2>Projects</h2>
    <table>
      <tr><th>Project</th><th>Status</th><th>Progress</th><th>Budget</th><th>Spent</th></tr>
      ${projects.map((p) => `<tr><td>${esc(p.title)}</td><td>${esc(p.status)}</td><td>${p.progressPct}%</td><td>${euros(p.budgetCents)}</td><td>${euros(p.spentCents)}</td></tr>`).join('') || '<tr><td colspan="5">No projects.</td></tr>'}
    </table>
  </div>

  <div class="card"><h2>Timeline highlights</h2>
    ${ctx.timeline.slice(0, 8).map((t) => `<p class="hl">${formatDate(t.createdAt)} — ${esc(t.title)}</p>`).join('') || '<p>No events.</p>'}
  </div>

  <div class="footer">Auguy Copilot — generated from system records. Answers and metrics reflect data on record at generation time.</div>
</body>
</html>`;
}

/** Trigger a print-to-PDF window with the report content. */
export function downloadReport(report: Report, ctx: Parameters<typeof renderReportHtml>[1]): void {
  const html = renderReportHtml(report, ctx);
  const w = window.open('', '_blank', 'width=900,height=1200');
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 400);
}
