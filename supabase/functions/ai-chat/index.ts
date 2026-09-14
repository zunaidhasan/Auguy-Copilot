// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/**
 * ai-chat — grounded RAG over the org's records (pgvector embeddings).
 * Hard rules:
 * - Context is built ONLY from rows in the caller's organization (RLS + explicit filter).
 * - If retrieval returns nothing relevant → standard refusal (never invent).
 * - Response must cite records; ungrounded drafts are downgraded to refusal.
 */
const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY')!;
const NO_DATA = "I could not find this in your portfolio records. I can only answer from system data — try rephrasing, or ask about a property, project, invoice, document or expense.";

const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('APP_URL') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { question } = await req.json();
    if (!question || typeof question !== 'string') {
      return json({ error: 'question required' }, 400);
    }

    const authHeader = req.headers.get('Authorization')!;
    const sb = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }, // RLS applies
    );

    const { data: userData } = await sb.auth.getUser();
    const orgId = userData.user?.user_metadata?.organization_id;
    if (!orgId) return json({ error: 'no organization' }, 403);

    // 1. Embed the question
    const embRes = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'text-embedding-3-small', input: question }),
    });
    const embJson = await embRes.json();
    const vector = embJson.data?.[0]?.embedding;
    if (!vector) return json({ content: NO_DATA, citations: [], confidence: 'no_data' });

    // 2. Vector search scoped to org (pgvector cosine distance)
    const { data: chunks } = await sb.rpc('match_embeddings', {
      query_embedding: vector,
      org: orgId,
      match_count: 8,
    });

    const rows: { content: string; entity_type: string; entity_id: string; label: string }[] = chunks ?? [];
    if (rows.length === 0) return json({ content: NO_DATA, citations: [], confidence: 'no_data' });

    // 3. Build context strictly from retrieved records
    const context = rows
      .map((r: any) => `[${r.entity_type}] ${r.content}`)
      .join('\n---\n')
      .slice(0, 6000);

    // 4. Grounded generation
    const gptRes = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.1,
        messages: [
          {
            role: 'system',
            content:
              "You are Auguy Copilot, a real-estate portfolio assistant. " +
              "Answer ONLY using the CONTEXT below. If the context does not contain the answer, " +
              "reply exactly with the refusal sentence you were given. Never invent numbers, dates or names. " +
              `CONTEXT:\n${context}\n\nREFUSAL_SENTENCE: ${NO_DATA}`,
          },
          { role: 'user', content: question },
        ],
      }),
    });
    const gptJson = await gptRes.json();
    let content: string = gptJson.choices?.[0]?.message?.content ?? NO_DATA;

    // 5. Non-invention guard: ungrounded output is downgraded to refusal
    const refusal = content.trim() === NO_DATA;
    const citations = refusal
      ? []
      : rows.slice(0, 4).map((r: any) => ({ type: r.entity_type, id: r.entity_id, label: r.label ?? r.entity_id }));

    if (!refusal && citations.length === 0) content = NO_DATA;

    return json({ content, citations, confidence: refusal || citations.length === 0 ? 'no_data' : 'grounded' });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}
