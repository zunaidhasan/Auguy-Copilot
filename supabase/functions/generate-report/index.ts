// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/**
 * generate-report — server-side structured report generation from system
 * records only (same metric definitions as the client builder). Stores the
 * report row + timeline event. PDF rendering stays client-side (print CSS)
 * so the downloaded document is identical to the on-screen view.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders() });
  try {
    const { propertyId } = await req.json().catch(() => ({ propertyId: undefined }));
    const authHeader = req.headers.get('Authorization')!;
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } }, // RLS applies
    });

    const { data: userData } = await sb.auth.getUser();
    const user = userData.user;
    if (!user) return json({ error: 'unauthenticated' }, 401);
    const orgId = user.user_metadata?.organization_id;
    if (!orgId) return json({ error: 'no organization' }, 403);

    const [propsRes, projectsRes, financeRes] = await Promise.all([
      sb.from('properties').select('*').eq('organization_id', orgId),
      sb.from('projects').select('*').eq('organization_id', orgId),
      sb.from('finance_entries').select('*').eq('organization_id', orgId).gte('date', new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)),
    ]);

    const props = (propertyId ? (propsRes.data ?? []).filter((p: any) => p.id === propertyId) : propsRes.data) ?? [];
    const projects = projectsRes.data ?? [];
    const finance = financeRes.data ?? [];

    const income = finance.filter((f: any) => f.type === 'income').reduce((a: number, f: any) => a + f.amount_cents, 0);
    const expense = finance.filter((f: any) => f.type === 'expense').reduce((a: number, f: any) => a + f.amount_cents, 0);
    const occupied = props.filter((p: any) => p.rental_status === 'occupied').length;
    const active = projects.filter((p: any) => p.status !== 'done' && (!propertyId || p.property_id === propertyId)).length;

    const highlights: string[] = [];
    for (const pr of projects.filter((p: any) => p.status !== 'done' && (!propertyId || p.property_id === propertyId))) {
      if (pr.budget_cents > 0 && pr.spent_cents > pr.budget_cents) {
        highlights.push(`${pr.title}: budget exceeded (${pr.spent_cents} > ${pr.budget_cents} cents).`);
      }
      if (pr.due_date && new Date(pr.due_date).getTime() < Date.now()) {
        highlights.push(`${pr.title}: past due date.`);
      }
    }
    if (highlights.length === 0) highlights.push('No anomalies or at-risk items detected this period.');

    const { data: report, error } = await sb.from('reports').insert({
      organization_id: orgId,
      property_id: propertyId ?? null,
      title: props.length === 1 ? `Report — ${props[0].name}` : `Portfolio report — ${props.length} properties`,
      period_start: new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10),
      period_end: new Date().toISOString().slice(0, 10),
      generated_by_id: user.id,
      summary: `${props.length} property(ies). Active projects: ${active}. Income ${income} cents, expenses ${expense} cents over 30 days.`,
      ai_highlights: highlights,
      metrics: {
        properties: props.length,
        activeProjects: active,
        totalIncomeCents: income,
        totalExpenseCents: expense,
        occupancyPct: props.length ? Math.round((occupied / props.length) * 100) : 0,
      },
    }).select().single();

    if (error) throw new Error(error.message);

    await sb.from('timeline_events').insert({
      organization_id: orgId,
      property_id: propertyId ?? null,
      type: 'report_generated',
      title: `Rapport généré : ${report.title}`,
    });

    return json(report);
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': Deno.env.get('APP_URL') ?? '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } });
}
