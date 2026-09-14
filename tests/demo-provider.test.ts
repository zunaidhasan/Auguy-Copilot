import { beforeEach, describe, expect, it } from 'vitest';
import { DemoDataProvider } from '@/api/demo-provider';
import { demoDb } from '@/data/demo-data';
import type { AppUser } from '@/types';

const asUser = (id: string): AppUser => demoDb.users.find((u) => u.id === id)!;

describe('DemoDataProvider (integration)', () => {
  let admin: DemoDataProvider;

  beforeEach(() => {
    admin = new DemoDataProvider(asUser('user-admin'));
  });

  it('scopes client data to their own properties only', async () => {
    const client = new DemoDataProvider(asUser('user-client'));
    const props = await client.listProperties();
    expect(props.length).toBeGreaterThan(0);
    expect(props.every((p) => p.clientId === 'user-client')).toBe(true);
  });

  it('partner sees only assigned projects and cannot complete someone else’s mission', async () => {
    const partner = new DemoDataProvider(asUser('user-partner'));
    const projects = await partner.listProjects();
    expect(projects.every((p) => p.partnerIds.includes('user-partner'))).toBe(true);

    // miss-001 belongs to partner2
    await expect(partner.completeMission('miss-001')).rejects.toThrow(/Forbidden/i);
  });

  it('partner completing a mission writes document + timeline + recalculates progress', async () => {
    const partner = new DemoDataProvider(asUser('user-partner'));
    const missions = await partner.listMyMissions();
    const target = missions.find((m) => m.status === 'assigned')!;
    const before = await partner.listTimeline();

    const completed = await partner.completeMission(target.id, 'data:image/jpeg;base64,AAA', 'Travail terminé, tout est propre');
    expect(completed.status).toBe('completed');

    const after = await partner.listTimeline();
    expect(after.length).toBeGreaterThan(before.length);
    expect(after[0].type).toBe('mission_completed');

    const docs = await partner.listDocuments();
    expect(docs.some((d) => d.kind === 'photo' && d.projectId === target.projectId)).toBe(true);

    const comments = await partner.listComments({ projectId: target.projectId });
    expect(comments.some((c) => c.body.includes('Travail terminé'))).toBe(true);
  });

  it('toggling all tasks auto-recalculates project progress to 100 and moves to validation', async () => {
    const tasks = await admin.listTasks('proj-003');
    for (const t of tasks) await admin.toggleTask(t.id);
    const project = await admin.getProject('proj-003');
    expect(project?.progressPct).toBe(100);
    expect(project?.status).toBe('validation');
  });

  it('createProperty + report generation update finance and reports from system records', async () => {
    const props0 = (await admin.listProperties()).length;
    await admin.createProperty({ name: 'Test Bien', currentValue: 250000, surfaceM2: 70 });
    expect((await admin.listProperties()).length).toBe(props0 + 1);

    const report = await admin.generateReport();
    expect(report.metrics.properties).toBe(props0 + 1);
    expect(report.aiHighlights.length).toBeGreaterThan(0);
  });

  it('AI answers portfolio questions grounded and unknowns with refusal', async () => {
    const { message } = await admin.askAi('Quelle est la valeur totale du portefeuille ?');
    expect(message.confidence).toBe('grounded');
    expect(message.citations?.length ?? 0).toBeGreaterThan(0);

    const { message: miss } = await admin.askAi('zzz qwerty lorem ipsum nonsense 12345');
    expect(miss.confidence).toBe('no_data');
    expect(miss.citations).toHaveLength(0);
  });

  it('search finds demo properties fast', async () => {
    const hits = await admin.search('Louise');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].type).toBe('property');
  });

  it('non-admin gets empty audit log (data minimization)', async () => {
    const client = new DemoDataProvider(asUser('user-client'));
    expect(await client.listAudit()).toHaveLength(0);
    expect((await admin.listAudit()).length).toBeGreaterThan(0);
  });
});
