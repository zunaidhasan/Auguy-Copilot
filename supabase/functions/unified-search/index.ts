// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/**
 * unified-search — natural-language search across properties, projects,
 * documents (incl. OCR), finance, timeline. <1s target via Postgres full-text
 * + trigram indexes. Org-scoped + RLS.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders() });
  try {
    const { query } = await req.json();
    if (!query || typeof query !== 'string') return json({ hits: [] });

    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization')! } },
    });

    // RPC performs org-scoped search across entities (defined in migration 0003)
    const { data, error } = await sb.rpc('unified_search', { q: query });
    if (error) throw new Error(error.message);

    return json({ hits: data ?? [] });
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
