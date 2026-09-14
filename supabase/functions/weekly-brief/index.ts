// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/**
 * weekly-brief — proactive AI brief for admins.
 * Scheduled (cron) + on-demand. Computed purely from system records:
 * anomalies (spend outliers), expiring/expired certificates, missing docs,
 * at-risk projects. Sends email via Resend to admins.
 */
const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY')!;
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
const FROM = Deno.env.get('REPORT_FROM_EMAIL') ?? 'Auguy Copilot <reports@auguy.example>';

Deno.serve(async () => {
  try {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    });

    const { data: orgs } = await sb.from('organizations').select('id, name');
    let sent = 0;

    for (const org of orgs ?? []) {
      const brief = await buildBrief(sb, org.id);
      if (!brief) continue;

      const { data: admins } = await sb
        .from('profiles').select('id, email').eq('organization_id', org.id).eq('role', 'admin');

      for (const admin of admins ?? []) {
        // In-app notification
        await sb.from('notifications').insert({
          organization_id: org.id,
          user_id: admin.id,
          title: 'Votre note hebdomadaire IA',
          body: brief.summary,
          severity: brief.priorities.some((p: any) => p.severity === 'critical') ? 'critical' : 'info',
          link: '/ai',
        });
        // Email via Resend
        if (RESEND_API_KEY && admin.email) {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              from: FROM,
              to: admin.email,
              subject: 'Auguy Copilot — Note hebdomadaire',
              html: renderHtml(brief, org.name),
            }),
          });
        }
        sent += 1;
      }
    }

    return new Response(JSON.stringify({ ok: true, sent }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 500 });
  }
});

async function buildBrief(sb: any, orgId: string) {
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [props, projects, finance, docs] = await Promise.all([
    sb.from('properties').select('*').eq('organization_id', orgId).then((r: any) => r.data ?? []),
    sb.from('projects').select('*').eq('organization_id', orgId).then((r: any) => r.data ?? []),
    sb.from('finance_entries').select('*').eq('organization_id', orgId).gte('date', since).then((r: any) => r.data ?? []),
    sb.from('documents').select('*').eq('organization_id', orgId).then((r: any) => r.data ?? []),
  ]);

  const priorities: any[] = [];
  const today = Date.now();

  // Spend anomalies (>30% above median by label family)
  const groups = new Map<string, number[]>();
  for (const f of finance.filter((x: any) => x.type === 'expense')) {
    const fam = (f.label as string).toLowerCase().split(/\s+/).slice(0, 2).join(' ');
    groups.set(fam, [...(groups.get(fam) ?? []), f.amount_cents]);
  }
  const anomalies: any[] = [];
  for (const [fam, amounts] of groups) {
    if (amounts.length < 3) continue;
    const sorted = [...amounts].sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)];
    for (const f of finance.filter((x: any) => x.type === 'expense')) {
      const fFam = (f.label as string).toLowerCase().split(/\s+/).slice(0, 2).join(' ');
      if (fFam === fam && med > 0 && f.amount_cents > med * 1.3) {
        anomalies.push({ f, dev: Math.round(((f.amount_cents - med) / med) * 100) });
      }
    }
  }
  for (const a of anomalies.slice(0, 2)) {
    priorities.push({ title: `Dépense inhabituelle : ${a.f.label}`, why: `+${a.dev}% vs médiane des dépenses similaires`, severity: 'critical' });
  }

  // Certificate deadlines
  const check = (p: any, kind: string, iso: string | null) => {
    if (!iso) return;
    const days = Math.ceil((new Date(iso).getTime() - today) / 86_400_000);
    if (days < 0) priorities.push({ title: `EXPIRÉ : ${kind} — ${p.name}`, why: `Expiré depuis ${-days} jours`, severity: 'critical' });
    else if (days < 45) priorities.push({ title: `${kind} bientôt expiré — ${p.name}`, why: `${days} jours restants`, severity: 'warning' });
  };
  for (const p of props) {
    check(p, 'PEB', p.peb_valid_until);
    check(p, 'Électrique', p.electrical_cert_valid_until);
    check(p, 'Assurance', p.insurance_valid_until);
  }

  // At-risk projects
  for (const pr of projects.filter((x: any) => x.status !== 'done')) {
    if (pr.due_date && new Date(pr.due_date).getTime() < today) {
      priorities.push({ title: `Chantier en retard : ${pr.title}`, why: 'Échéance dépassée', severity: 'warning' });
    } else if (pr.budget_cents > 0 && pr.spent_cents > pr.budget_cents) {
      priorities.push({ title: `Budget dépassé : ${pr.title}`, why: `${pr.spent_cents} > ${pr.budget_cents} cents`, severity: 'warning' });
    }
  }

  if (priorities.length === 0) return null;

  return {
    summary: `${priorities.length} action(s) prioritaire(s) cette semaine.`,
    priorities,
    missingDocs: props.filter((p: any) => !p.peb_valid_until).map((p: any) => `${p.name} — PEB manquant`),
    expiring: [] as string[],
  };
}

function renderHtml(brief: any, orgName: string): string {
  const items = brief.priorities
    .map((p: any) => `<li><b>${p.title}</b> — ${p.why}</li>`)
    .join('');
  return `
  <div style="font-family:sans-serif;max-width:560px;margin:0 auto">
    <h2 style="color:#b98a00">Auguy Copilot — Note hebdomadaire</h2>
    <p>${brief.summary}</p>
    <ul>${items}</ul>
    ${brief.missingDocs?.length ? `<p style="color:#666">Documents manquants : ${brief.missingDocs.join(' · ')}</p>` : ''}
    <p style="color:#999;font-size:12px">${orgName} — généré à partir de vos enregistrements système.</p>
  </div>`;
}
