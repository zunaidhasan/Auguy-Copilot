// Search, RAG, briefs, answers: shared logic used by both demo mode and Edge Functions.
import type {
  AiCitation, AiMessage, DocumentRecord, FinanceEntry, Property, Project,
  TimelineEvent, WeeklyBrief,
} from '@/types';
import { NO_DATA_RESPONSE, buildContextBlock, type RagChunk } from '@/lib/ai-guard';
import { detectAnomalies, complianceDeadlines, projectRisks, type SpendAnomaly } from '@/lib/analytics';
import { euros } from '@/lib/utils';
import { uid, nowIso } from '@/lib/utils';

// ─── Unified search ──────────────────────────────────────────────────────

export type SearchHit = {
  type: 'property' | 'project' | 'document' | 'invoice' | 'timeline' | 'comment';
  id: string;
  title: string;
  subtitle?: string;
  link: string;
  score: number;
};

const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function scoreText(haystack: string | undefined, terms: string[]): number {
  if (!haystack) return 0;
  const h = normalize(haystack);
  let score = 0;
  for (const term of terms) {
    if (h.includes(term)) score += term.length >= 4 ? 3 : 2;
  }
  return score;
}

/** Unified natural-language search across the whole portfolio. Pure + fast (<1s). */
export function searchPortfolio(
  query: string,
  data: {
    properties: Property[];
    projects: Project[];
    documents: DocumentRecord[];
    finance: FinanceEntry[];
    timeline: TimelineEvent[];
    comments: { id: string; body: string; authorName: string }[];
  },
): SearchHit[] {
  const q = normalize(query.trim());
  if (!q) return [];
  const terms = q.split(/\s+/).filter((t) => t.length > 1);
  const hits: SearchHit[] = [];

  for (const p of data.properties) {
    const score =
      scoreText(p.name, terms) + scoreText(p.address, terms) + scoreText(p.city, terms) +
      scoreText(p.notes, terms) + scoreText(p.pebScore, terms);
    if (score > 0) hits.push({ type: 'property', id: p.id, title: p.name, subtitle: `${p.address}, ${p.city}`, link: `/properties/${p.id}`, score });
  }

  for (const pr of data.projects) {
    const score = scoreText(pr.title, terms) + scoreText(pr.description, terms) + scoreText(pr.status, terms);
    if (score > 0) hits.push({ type: 'project', id: pr.id, title: pr.title, subtitle: pr.status, link: `/projects?focus=${pr.id}`, score });
  }

  for (const d of data.documents) {
    const score =
      scoreText(d.name, terms) + scoreText(d.ocr?.issuer, terms) + scoreText(d.ocr?.reference, terms) +
      scoreText(d.kind, terms);
    if (score > 0) hits.push({ type: 'document', id: d.id, title: d.name, subtitle: d.ocr?.issuer ?? d.kind, link: `/documents?focus=${d.id}`, score });
  }

  for (const f of data.finance) {
    const score = scoreText(f.label, terms) + (f.type === 'expense' && /facture|invoice|depense|dépense/.test(q) ? 2 : 0);
    if (score > 0) hits.push({ type: 'invoice', id: f.id, title: f.label, subtitle: euros(f.amountCents), link: `/properties/${f.propertyId}?tab=finance`, score });
  }

  for (const t of data.timeline) {
    const score = scoreText(t.title, terms) + scoreText(t.detail, terms);
    if (score > 0) hits.push({ type: 'timeline', id: t.id, title: t.title, subtitle: t.type, link: `/timeline`, score });
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, 30);
}

// ─── RAG: retrieval over system records ─────────────────────────────────

export type RagSource = {
  properties: Property[];
  projects: Project[];
  documents: DocumentRecord[];
  finance: FinanceEntry[];
  timeline: TimelineEvent[];
};

/** Build RAG chunks from system records ONLY (never free-form model memory). */
export function buildRagChunks(query: string, data: RagSource): RagChunk[] {
  const q = normalize(query);
  const chunks: RagChunk[] = [];
  const relevant = <T>(texts: (string | undefined)[], item: T): boolean =>
    terms(texts).some((t) => q.split(/\s+/).some((w) => w.length > 2 && t.includes(w)));

  const terms = (texts: (string | undefined)[]): string[] =>
    texts.filter(Boolean).map((t) => normalize(t as string));

  const relevantSimple = (texts: (string | undefined)[]): boolean => {
    const hay = terms(texts).join(' ');
    return q.split(/\s+/).filter((w) => w.length > 2).some((w) => hay.includes(w));
  };

  for (const p of data.properties) {
    const hay = [p.name, p.address, p.city, p.notes, p.pebScore, p.type].join(' ');
    const isAboutProp =
      relevantSimple([p.name, p.address, p.city]) ||
      /portefeuille|portfolio|tous|all|biens|properties|combien|how many|valeur|value|rendement|yield/i.test(query);
    if (!isAboutProp) continue;
    chunks.push({
      text: [
        `Property: ${p.name}`,
        `Address: ${p.address}, ${p.postalCode} ${p.city}, ${p.country}`,
        `Type: ${p.type}, Surface: ${p.surfaceM2} m²`,
        `Value: ${euros(p.currentValue)}`,
        p.monthlyRent ? `Rent: ${euros(p.monthlyRent)}/month` : 'Rent: unknown',
        p.annualYieldPct != null ? `Yield: ${p.annualYieldPct}%` : '',
        p.pebScore ? `PEB: ${p.pebScore}` : 'PEB: unknown',
        `Occupancy: ${p.rentalStatus}`,
        p.notes ? `Notes: ${p.notes}` : '',
      ].filter(Boolean).join('\n'),
      citation: { type: 'property', id: p.id, label: p.name },
    });
  }

  for (const d of data.documents) {
    if (!relevantSimple([d.name, d.ocr?.issuer, d.ocr?.reference, d.kind])) continue;
    chunks.push({
      text: [
        `Document: ${d.name} (kind: ${d.kind})`,
        d.ocr?.issuer ? `Issuer: ${d.ocr.issuer}` : '',
        d.ocr?.amountCents ? `Amount: ${euros(d.ocr.amountCents)}` : '',
        d.ocr?.date ? `Date: ${d.ocr.date}` : '',
        d.ocr?.reference ? `Reference: ${d.ocr.reference}` : '',
      ].filter(Boolean).join('\n'),
      citation: { type: 'document', id: d.id, label: d.name },
    });
  }

  for (const pr of data.projects) {
    if (!relevantSimple([pr.title, pr.description, pr.status])) continue;
    chunks.push({
      text: [
        `Project: ${pr.title}`,
        `Status: ${pr.status}, Progress: ${pr.progressPct}%`,
        `Budget: ${euros(pr.budgetCents)}, Spent: ${euros(pr.spentCents)}`,
        pr.dueDate ? `Due: ${pr.dueDate}` : '',
      ].filter(Boolean).join('\n'),
      citation: { type: 'project', id: pr.id, label: pr.title },
    });
  }

  for (const f of data.finance) {
    if (!relevantSimple([f.label])) continue;
    chunks.push({
      text: `${f.type === 'income' ? 'Income' : 'Expense'}: ${f.label} — ${euros(f.amountCents)} (${f.date})`,
      citation: { type: 'finance', id: f.id, label: f.label },
    });
  }

  for (const t of data.timeline) {
    if (!relevantSimple([t.title, t.detail])) continue;
    chunks.push({
      text: `Timeline: ${t.title} (${t.createdAt})`,
      citation: { type: 'timeline', id: t.id, label: t.title },
    });
  }

  return chunks;
}

// ─── AI answer assembly (deterministic, no invention) ───────────────────

export type PortfolioStats = {
  propertyCount: number;
  totalValueCents: number;
  avgYieldPct: number | null;
  activeProjects: number;
  incomeCents: number;
  expenseCents: number;
};

export function portfolioStats(data: RagSource): PortfolioStats {
  const yields = data.properties.map((p) => p.annualYieldPct).filter((y): y is number => y != null);
  return {
    propertyCount: data.properties.length,
    totalValueCents: data.properties.reduce((a, p) => a + p.currentValue, 0),
    avgYieldPct: yields.length ? yields.reduce((a, b) => a + b, 0) / yields.length : null,
    activeProjects: data.projects.filter((p) => p.status !== 'done').length,
    incomeCents: data.finance.filter((f) => f.type === 'income').reduce((a, f) => a + f.amountCents, 0),
    expenseCents: data.finance.filter((f) => f.type === 'expense').reduce((a, f) => a + f.amountCents, 0),
  };
}

const INTENT_PATTERNS: { re: RegExp; kind: string }[] = [
  { re: /facture|invoice|dépense|depense|expense|spend|coût|cout|payé|paye/i, kind: 'expenses' },
  { re: /loyer|rent|revenu|income/i, kind: 'rent' },
  { re: /peb|epc|certificat|certificate/i, kind: 'certificates' },
  { re: /chantier|projet|project|work|travaux/i, kind: 'projects' },
  { re: /document|contrat|contract|assurance|insurance|police/i, kind: 'documents' },
  { re: /valeur|value|worth|portefeuille|portfolio|combien|how much|how many|total/i, kind: 'portfolio' },
  { re: /anomalie|anomaly|étrange|etrange|unusual|outlier|alerte|alert/i, kind: 'anomalies' },
];

function detectIntent(q: string): string[] {
  return INTENT_PATTERNS.filter((p) => p.re.test(q)).map((p) => p.kind);
}

/**
 * Deterministic grounded answer builder (used in demo mode and as the
 * offline/fallback path in production). Composes the answer ONLY from
 * retrieved records; attaches citations; returns refusal when nothing matches.
 */
export function composeGroundedAnswer(
  query: string,
  data: RagSource,
  locale: 'fr' | 'en' | 'nl' = 'fr',
): { content: string; citations: AiCitation[]; confidence: AiMessage['confidence'] } {
  const chunks = buildRagChunks(query, data);
  const intents = detectIntent(query);

  if (chunks.length === 0) {
    return { content: NO_DATA_RESPONSE, citations: [], confidence: 'no_data' };
  }

  const parts: string[] = [];
  const citations: AiCitation[] = [];
  const seen = new Set<string>();
  const addCite = (c: AiCitation) => {
    const key = `${c.type}:${c.id}`;
    if (!seen.has(key)) { seen.add(key); citations.push(c); }
  };

  const stats = portfolioStats(data);

  if (intents.includes('portfolio')) {
    const val = euros(stats.totalValueCents);
    const y = stats.avgYieldPct != null ? `${stats.avgYieldPct.toFixed(1)}%` : 'n/a';
    if (locale === 'en') {
      parts.push(`Per records: ${stats.propertyCount} properties, portfolio value ${val}, average yield ${y}. ${stats.activeProjects} active project(s).`);
    } else {
      parts.push(`D'après vos enregistrements : ${stats.propertyCount} biens, valeur du portefeuille ${val}, rendement moyen ${y}. ${stats.activeProjects} chantier(s) actif(s).`);
    }
  }

  if (intents.includes('expenses') || intents.includes('anomalies')) {
    const anomalies = detectAnomalies(data.finance);
    if (anomalies.length) {
      for (const a of anomalies.slice(0, 3)) {
        parts.push(
          locale === 'en'
            ? `⚠ ${a.reason} (median ${euros(a.peerMedianCents)}). Recorded on ${a.entry.date}.`
            : `⚠ ${a.reason} (médiane ${euros(a.peerMedianCents)}). Enregistrée le ${a.entry.date}.`,
        );
        addCite({ type: 'finance', id: a.entry.id, label: a.entry.label });
      }
    } else if (intents.includes('anomalies')) {
      parts.push(locale === 'en' ? 'No spend anomalies detected in your records.' : 'Aucune anomalie de dépense détectée dans vos enregistrements.');
    }
  }

  if (intents.includes('certificates')) {
    const deadlines = complianceDeadlines(data.properties, 90);
    if (deadlines.length) {
      for (const d of deadlines.slice(0, 5)) {
        const label = d.kind === 'peb' ? 'PEB' : d.kind === 'electrical' ? 'electrical' : 'insurance';
        parts.push(
          locale === 'en'
            ? `⚠ ${label} for ${d.propertyName}: ${d.daysLeft < 0 ? `expired ${-d.daysLeft} days ago` : `${d.daysLeft} days left`}.`
            : `⚠ ${label === 'electrical' ? 'Certificat électrique' : label} pour ${d.propertyName} : ${d.daysLeft < 0 ? `expiré depuis ${-d.daysLeft} jours` : `${d.daysLeft} jours restants`}.`,
        );
        addCite({ type: 'property', id: d.propertyId, label: d.propertyName });
      }
    } else {
      parts.push(locale === 'en' ? 'All certificates are valid beyond 90 days.' : 'Tous les certificats sont valides au-delà de 90 jours.');
    }
  }

  if (intents.includes('projects')) {
    for (const pr of data.projects.filter((p) => p.status !== 'done').slice(0, 5)) {
      parts.push(
        locale === 'en'
          ? `Project "${pr.title}": ${pr.status}, ${pr.progressPct}% done, spent ${euros(pr.spentCents)} of ${euros(pr.budgetCents)}.`
          : `Chantier « ${pr.title} » : ${pr.status}, ${pr.progressPct} % fait, dépensé ${euros(pr.spentCents)} sur ${euros(pr.budgetCents)}.`,
      );
      addCite({ type: 'project', id: pr.id, label: pr.title });
    }
  }

  // Direct record hits from RAG chunks
  const direct = chunks.filter((c) => c.citation.type !== 'timeline').slice(0, 6);
  for (const c of direct) {
    if (parts.length >= 8) break;
    const label = c.citation.label;
    if (!parts.some((p) => p.includes(label))) {
      parts.push(`• ${c.text.split('\n').join(' — ')}`);
    }
    addCite(c.citation);
  }

  if (parts.length === 0) {
    // Chunks matched but no intent: summarize the top records.
    for (const c of chunks.slice(0, 4)) {
      parts.push(`• ${c.text.split('\n').join(' — ')}`);
      addCite(c.citation);
    }
  }

  return { content: parts.join('\n'), citations, confidence: 'grounded' };
}

// ─── Weekly brief (proactive AI) ────────────────────────────────────────

export function composeWeeklyBrief(
  data: RagSource & { comments?: { body: string }[] },
  locale: 'fr' | 'en' | 'nl' = 'fr',
): WeeklyBrief {
  const anomalies: SpendAnomaly[] = detectAnomalies(data.finance);
  const deadlines = complianceDeadlines(data.properties, 60);
  const risks = projectRisks(
    data.projects,
    [],
    data.documents,
  );

  const priorities: WeeklyBrief['priorities'] = [];
  for (const a of anomalies.slice(0, 2)) {
    priorities.push({
      title: locale === 'en' ? `Unusual spend: ${a.entry.label}` : `Dépense inhabituelle : ${a.entry.label}`,
      why: a.reason,
      severity: 'critical',
    });
  }
  for (const d of deadlines.filter((x) => x.daysLeft < 0).slice(0, 2)) {
    priorities.push({
      title: locale === 'en' ? `Expired: ${d.kind.toUpperCase()} on ${d.propertyName}` : `Expiré : ${d.kind.toUpperCase()} sur ${d.propertyName}`,
      why: locale === 'en' ? `Expired ${-d.daysLeft} days ago — compliance risk.` : `Expiré depuis ${-d.daysLeft} jours — risque de conformité.`,
      severity: 'critical',
    });
  }
  for (const r of risks.slice(0, 2)) {
    priorities.push({
      title: locale === 'en' ? `Project at risk: ${r.project.title}` : `Chantier à risque : ${r.project.title}`,
      why: r.reason,
      severity: 'warning',
    });
  }
  for (const d of deadlines.filter((x) => x.daysLeft >= 0).slice(0, 2)) {
    priorities.push({
      title: locale === 'en' ? `${d.kind.toUpperCase()} expiring: ${d.propertyName}` : `${d.kind.toUpperCase()} bientôt expiré : ${d.propertyName}`,
      why: locale === 'en' ? `${d.daysLeft} days left.` : `${d.daysLeft} jours restants.`,
      severity: 'info',
    });
  }

  const missingDocs: string[] = [];
  for (const p of data.properties) {
    if (!p.pebValidUntil) missingDocs.push(`${p.name} — PEB missing`);
    if (!p.insuranceValidUntil) missingDocs.push(`${p.name} — insurance certificate missing`);
  }

  const summary =
    locale === 'en'
      ? `${priorities.length} priority action(s) this week across ${data.properties.length} properties. ${anomalies.length} spend anomaly(ies), ${deadlines.length} certificate deadline(s), ${risks.length} project risk(s).`
      : `${priorities.length} action(s) prioritaire(s) cette semaine sur ${data.properties.length} biens. ${anomalies.length} anomalie(s) de dépense, ${deadlines.length} échéance(s) de certificat, ${risks.length} chantier(s) à risque.`;

  return {
    periodStart: new Date(Date.now() - 7 * 86_400_000).toISOString(),
    periodEnd: nowIso(),
    priorities: priorities.slice(0, 6),
    missingDocs: missingDocs.slice(0, 6),
    unusualSpend: anomalies.slice(0, 3).map((a) => ({ label: a.entry.label, amountCents: a.entry.amountCents, deviationPct: a.deviationPct })),
    expiringCertificates: deadlines.map((d) => `${d.propertyName} — ${d.kind} — ${d.daysLeft < 0 ? 'expired' : `${d.daysLeft}d`}`),
    summary,
  };
}
