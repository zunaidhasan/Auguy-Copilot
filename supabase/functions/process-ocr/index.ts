// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/**
 * process-ocr — runs once per uploaded document (cost control: ocr_status guard).
 * Vision model extracts {issuer, amount, date, reference}; invoices are linked
 * into finance as expenses. Never re-processes (idempotent).
 */
const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY')!;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  try {
    const { documentId } = await req.json();
    const sb = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, // service role: update OCR columns
      { auth: { persistSession: false } },
    );

    const { data: doc, error } = await sb.from('documents').select('*').eq('id', documentId).single();
    if (error || !doc) return json({ error: 'document not found' }, 404);
    if (doc.ocr_status === 'done' || doc.ocr_status === 'skipped') {
      return json({ skipped: true }); // never re-process
    }
    if (!doc.url.startsWith('http') && !doc.url.includes('/')) {
      await sb.from('documents').update({ ocr_status: 'skipped' }).eq('id', documentId);
      return json({ skipped: true });
    }

    const { data: file } = await sb.storage.from('documents').download(doc.url.split('/').slice(1).join('/'));
    if (!file) {
      await sb.from('documents').update({ ocr_status: 'failed' }).eq('id', documentId);
      return json({ error: 'file not reachable' }, 400);
    }

    const base64 = btoa(String.fromCharCode(...new Uint8Array(await file.arrayBuffer())));
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, 'Content-Type': 'application/pdf' in {} ? '' : 'application/json' },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Extract JSON {issuer, amount, date(YYYY-MM-DD), reference} from this document. Use null when absent. JSON only.',
              },
              { type: 'image_url', image_url: { url: `data:${doc.mime_type};base64,${base64}` } },
            ],
          },
        ],
      }),
    });
    const out = await res.json();
    const text: string = out.choices?.[0]?.message?.content ?? '';
    let parsed: any = {};
    try {
      parsed = JSON.parse(text.replace(/```json|```/g, '').trim());
    } catch {
      parsed = {};
    }

    await sb.from('documents').update({
      issuer: parsed.issuer ?? null,
      amount_cents: parsed.amount ? Math.round(Number(parsed.amount) * 100) : null,
      doc_date: parsed.date ?? null,
      reference: parsed.reference ?? null,
      ocr_status: 'done',
    }).eq('id', documentId);

    // Event-driven: invoice → finance entry + timeline (once)
    if (doc.kind === 'invoice' && parsed.amount) {
      const { data: proj } = await sb.from('projects').select('property_id').eq('id', doc.project_id).maybeSingle();
      await sb.from('finance_entries').insert({
        organization_id: doc.organization_id,
        property_id: proj?.property_id ?? doc.property_id,
        project_id: doc.project_id,
        type: 'expense',
        label: parsed.issuer ?? doc.name,
        amount_cents: Math.round(Number(parsed.amount) * 100),
        date: parsed.date ?? new Date().toISOString().slice(0, 10),
        document_id: doc.id,
      });
      await sb.from('timeline_events').insert({
        organization_id: doc.organization_id,
        property_id: proj?.property_id ?? doc.property_id,
        project_id: doc.project_id,
        type: 'finance_added',
        title: `Facture extraite (OCR) : ${parsed.issuer ?? doc.name}`,
        detail: `${parsed.amount} € — ref ${parsed.reference ?? '—'}`,
      });
    }

    return json({ ok: true });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
