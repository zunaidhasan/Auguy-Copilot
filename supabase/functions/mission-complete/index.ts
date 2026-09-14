// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/**
 * mission-complete — partner field app endpoint.
 * Flow: verify partner owns mission → store photo → append voice transcript as comment
 * → mark complete → auto-complete matching task → notify admins → timeline event.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders() });
  try {
    const { missionId, photoDataUrl, voiceTranscript } = await req.json();
    const authHeader = req.headers.get('Authorization')!;
    const sbUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    });
    const sbAdmin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    });

    const { data: userData } = await sbUser.auth.getUser();
    const user = userData.user;
    if (!user) return json({ error: 'unauthenticated' }, 401);

    const { data: mission } = await sbAdmin.from('missions').select('*').eq('id', missionId).single();
    if (!mission) return json({ error: 'mission not found' }, 404);
    if (mission.partner_id !== user.id) return json({ error: 'forbidden' }, 403); // partner isolation

    const { data: project } = await sbAdmin.from('projects').select('property_id, title').eq('id', mission.project_id).single();

    // 1. Photo (already compressed client-side)
    if (photoDataUrl?.startsWith('data:image/')) {
      const base64 = photoDataUrl.split(',')[1];
      const bin = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const path = `${mission.organization_id}/${user.id}/${missionId}-${Date.now()}.jpg`;
      await sbAdmin.storage.from('mission-photos').upload(path, bin, { contentType: 'image/jpeg' });
      await sbAdmin.from('documents').insert({
        organization_id: mission.organization_id,
        property_id: project?.property_id,
        project_id: mission.project_id,
        uploaded_by_id: user.id,
        name: `Photo mission — ${mission.title}`,
        kind: 'photo',
        mime_type: 'image/jpeg',
        size_bytes: bin.byteLength,
        url: path,
        ocr_status: 'skipped',
      });
    }

    // 2. Voice transcript as comment
    if (voiceTranscript) {
      await sbAdmin.from('comments').insert({
        organization_id: mission.organization_id,
        project_id: mission.project_id,
        author_id: user.id,
        author_name: (user.user_metadata?.full_name as string) ?? 'Partner',
        body: `(voix) ${voiceTranscript}`,
      });
    }

    // 3. Mark complete
    await sbAdmin.from('missions').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', missionId);

    // 4. Auto-complete matching open task + progress trigger handles recalc
    const { data: task } = await sbAdmin
      .from('tasks').select('id').eq('project_id', mission.project_id).eq('done', false)
      .ilike('title', `%${mission.title.slice(0, 10)}%`).limit(1).maybeSingle();
    if (task) {
      await sbAdmin.from('tasks').update({ done: true, completed_at: new Date().toISOString() }).eq('id', task.id);
    }

    // 5. Timeline + notifications to org admins
    await sbAdmin.from('timeline_events').insert({
      organization_id: mission.organization_id,
      property_id: project?.property_id,
      project_id: mission.project_id,
      type: 'mission_completed',
      actor_id: user.id,
      actor_name: user.user_metadata?.full_name ?? 'Partner',
      title: `Mission terminée : ${mission.title}`,
    });

    const { data: admins } = await sbAdmin.from('profiles').select('id').eq('organization_id', mission.organization_id).eq('role', 'admin');
    if (admins?.length) {
      await sbAdmin.from('notifications').insert(
        admins.map((a: any) => ({
          organization_id: mission.organization_id,
          user_id: a.id,
          title: 'Mission terminée',
          body: `${user.user_metadata?.full_name ?? 'Partenaire'} a terminé la mission « ${mission.title} ».`,
          severity: 'info',
          link: `/projects?focus=${mission.project_id}`,
        })),
      );
    }

    return json({ ok: true });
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
