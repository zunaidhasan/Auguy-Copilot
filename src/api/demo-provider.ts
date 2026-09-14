import type { DataProvider, AiMessageType } from './provider';
import type {
  AppUser, AuditEntry, Comment, DocumentRecord, FinanceEntry, Mission, Notification,
  Property, Project, ProjectStatus, Report, Task, TimelineEvent,
} from '@/types';
import type { WeeklyBrief } from '@/types';
import { demoDb } from '@/data/demo-data';
import { uid, nowIso, cloneDeep } from '@/lib/utils';
import { computeHealthScore } from '@/lib/health-score';
import { composeGroundedAnswer, composeWeeklyBrief, searchPortfolio } from '@/lib/ai-engine';
import { buildReport } from '@/lib/report';
import { NO_DATA_RESPONSE } from '@/lib/ai-guard';

/** In-memory demo backend implementing the DataProvider contract with role scoping. */
export class DemoDataProvider implements DataProvider {
  private db: typeof demoDb;
  private user: AppUser;

  constructor(user: AppUser) {
    this.db = cloneDeep(demoDb);
    this.user = user;
  }

  // ─── helpers ─────────────────────────────────────────────────────────
  private org<T extends { organizationId: string }>(rows: T[]): T[] {
    return rows.filter((r) => r.organizationId === this.user.organizationId);
  }

  private scopeProperties(): Property[] {
    const all = this.org(this.db.properties);
    if (this.user.role === 'client') return all.filter((p) => p.clientId === this.user.id);
    return all;
  }

  private scopeProjects(): Project[] {
    const all = this.org(this.db.projects);
    if (this.user.role === 'partner') return all.filter((p) => p.partnerIds.includes(this.user.id));
    return all;
  }

  private pushTimeline(e: Omit<TimelineEvent, 'id' | 'organizationId' | 'createdAt'>) {
    const event: TimelineEvent = {
      id: uid('tl'),
      organizationId: this.user.organizationId,
      createdAt: nowIso(),
      actorId: this.user.id,
      actorName: this.user.fullName,
      ...e,
    };
    this.db.timeline.unshift(event);
    return event;
  }

  private audit(action: string, entity: string, entityId?: string, detail?: string) {
    const entry: AuditEntry = {
      id: uid('aud'),
      organizationId: this.user.organizationId,
      actorId: this.user.id,
      actorName: this.user.fullName,
      action,
      entity,
      entityId,
      detail,
      createdAt: nowIso(),
    };
    this.db.audit.unshift(entry);
  }

  private notify(userIds: string[], title: string, body: string, severity: Notification['severity'], link?: string) {
    for (const userId of userIds) {
      if (userId === this.user.id) continue;
      this.db.notifications.unshift({
        id: uid('notif'),
        organizationId: this.user.organizationId,
        userId,
        title,
        body,
        read: false,
        severity,
        link,
        createdAt: nowIso(),
      });
    }
  }

  // ─── properties ──────────────────────────────────────────────────────
  async listProperties() {
    return cloneDeep(this.scopeProperties());
  }

  async getProperty(id: string) {
    return this.scopeProperties().find((p) => p.id === id) ?? null;
  }

  async createProperty(input: Partial<Property>) {
    const now = nowIso();
    const property: Property = {
      id: uid('prop'),
      organizationId: this.user.organizationId,
      clientId: input.clientId ?? this.user.id,
      name: input.name ?? 'Nouveau bien',
      address: input.address ?? '',
      city: input.city ?? '',
      postalCode: input.postalCode ?? '',
      country: input.country ?? 'Belgique',
      type: input.type ?? 'apartment',
      surfaceM2: input.surfaceM2 ?? 0,
      rooms: input.rooms,
      yearBuilt: input.yearBuilt,
      currentValue: input.currentValue ?? 0,
      monthlyRent: input.monthlyRent,
      monthlyCharges: input.monthlyCharges,
      annualYieldPct: input.annualYieldPct,
      pebScore: input.pebScore,
      pebValidUntil: input.pebValidUntil,
      electricalCertValidUntil: input.electricalCertValidUntil,
      insuranceValidUntil: input.insuranceValidUntil,
      rentalStatus: input.rentalStatus ?? 'vacant',
      photoUrls: input.photoUrls ?? [],
      notes: input.notes,
      createdAt: now,
      updatedAt: now,
    };
    this.db.properties.unshift(property);
    this.audit('create', 'property', property.id, property.name);
    this.pushTimeline({ type: 'property_created', propertyId: property.id, title: `Bien créé : ${property.name}` });
    return cloneDeep(property);
  }

  async updateProperty(id: string, patch: Partial<Property>) {
    const p = this.db.properties.find((x) => x.id === id && x.organizationId === this.user.organizationId);
    if (!p) throw new Error('Property not found');
    Object.assign(p, patch, { updatedAt: nowIso() });
    this.audit('update', 'property', id, p.name);
    return cloneDeep(p);
  }

  async deleteProperty(id: string) {
    const idx = this.db.properties.findIndex((x) => x.id === id && x.organizationId === this.user.organizationId);
    if (idx >= 0) {
      const [removed] = this.db.properties.splice(idx, 1);
      this.audit('delete', 'property', id, removed?.name);
    }
  }

  // ─── projects ────────────────────────────────────────────────────────
  async listProjects() {
    return cloneDeep(this.scopeProjects());
  }

  async getProject(id: string) {
    return this.scopeProjects().find((p) => p.id === id) ?? null;
  }

  async createProject(input: Partial<Project>) {
    const now = nowIso();
    const project: Project = {
      id: uid('proj'),
      organizationId: this.user.organizationId,
      propertyId: input.propertyId ?? '',
      title: input.title ?? 'Nouveau chantier',
      description: input.description,
      status: 'todo',
      budgetCents: input.budgetCents ?? 0,
      spentCents: 0,
      progressPct: 0,
      partnerIds: input.partnerIds ?? [],
      dueDate: input.dueDate,
      createdAt: now,
      updatedAt: now,
    };
    this.db.projects.unshift(project);
    this.audit('create', 'project', project.id, project.title);
    this.pushTimeline({ type: 'project_created', propertyId: project.propertyId, projectId: project.id, title: `Chantier créé : ${project.title}` });
    if (project.partnerIds.length) {
      this.notify(project.partnerIds, 'Nouveau chantier', `Vous avez été assigné au chantier « ${project.title} ».`, 'info', '/app/missions');
    }
    return cloneDeep(project);
  }

  async updateProject(id: string, patch: Partial<Project>) {
    const p = this.db.projects.find((x) => x.id === id && x.organizationId === this.user.organizationId);
    if (!p) throw new Error('Project not found');
    Object.assign(p, patch, { updatedAt: nowIso() });
    this.audit('update', 'project', id, p.title);
    return cloneDeep(p);
  }

  async setProjectStatus(id: string, status: ProjectStatus) {
    const p = await this.updateProject(id, { status });
    this.pushTimeline({ type: 'project_status_changed', propertyId: p.propertyId, projectId: id, title: `Chantier « ${p.title} » → ${status}` });
    return p;
  }

  async listTasks(projectId: string) {
    return cloneDeep(this.org(this.db.tasks).filter((t) => t.projectId === projectId).sort((a, b) => a.order - b.order));
  }

  async createTask(projectId: string, title: string, assigneeId?: string) {
    const tasks = this.db.tasks.filter((t) => t.projectId === projectId);
    const task: Task = {
      id: uid('task'),
      organizationId: this.user.organizationId,
      projectId,
      title,
      done: false,
      assigneeId,
      order: tasks.length + 1,
    };
    this.db.tasks.push(task);
    this.recalcProgress(projectId);
    return cloneDeep(task);
  }

  async toggleTask(taskId: string) {
    const t = this.db.tasks.find((x) => x.id === taskId && x.organizationId === this.user.organizationId);
    if (!t) throw new Error('Task not found');
    t.done = !t.done;
    t.completedAt = t.done ? nowIso() : undefined;
    if (t.done) {
      const project = this.db.projects.find((p) => p.id === t.projectId);
      this.pushTimeline({ type: 'task_completed', propertyId: project?.propertyId, projectId: t.projectId, title: `Tâche terminée : ${t.title}` });
    }
    this.recalcProgress(t.projectId);
    this.audit('update', 'task', taskId, t.title);
    return cloneDeep(t);
  }

  private recalcProgress(projectId: string) {
    const tasks = this.db.tasks.filter((t) => t.projectId === projectId);
    const pr = this.db.projects.find((p) => p.id === projectId);
    if (!pr || tasks.length === 0) return;
    const done = tasks.filter((t) => t.done).length;
    pr.progressPct = Math.round((done / tasks.length) * 100);
    pr.updatedAt = nowIso();
    if (pr.progressPct === 100 && pr.status !== 'done') {
      pr.status = 'validation';
      this.pushTimeline({ type: 'project_status_changed', propertyId: pr.propertyId, projectId, title: `Chantier « ${pr.title} » → validation (100 %)` });
    }
  }

  // ─── missions (partner) ──────────────────────────────────────────────
  async listMyMissions() {
    const missions = this.org(this.db.missions).filter((m) => m.partnerId === this.user.id);
    return cloneDeep(missions.sort((a, b) => (b.scheduledFor ?? '').localeCompare(a.scheduledFor ?? '')));
  }

  async completeMission(missionId: string, photoDataUrl?: string, voiceTranscript?: string) {
    const m: Mission | undefined = this.db.missions.find(
      (x) => x.id === missionId && x.organizationId === this.user.organizationId,
    );
    if (!m) throw new Error('Mission not found');
    if (m.partnerId !== this.user.id) throw new Error('Forbidden: mission belongs to another partner');

    m.status = 'completed';
    m.completedAt = nowIso();

    if (photoDataUrl && photoDataUrl.startsWith('data:image/')) {
      const project = this.db.projects.find((p) => p.id === m.projectId);
      const doc: DocumentRecord = {
        id: uid('doc'),
        organizationId: this.user.organizationId,
        propertyId: project?.propertyId,
        projectId: m.projectId,
        uploadedById: this.user.id,
        name: `Photo mission — ${m.title}`,
        kind: 'photo',
        mimeType: 'image/jpeg',
        sizeBytes: Math.round((photoDataUrl.length * 3) / 4),
        url: photoDataUrl,
        createdAt: nowIso(),
      };
      this.db.documents.unshift(doc);
    }

    if (voiceTranscript) {
      this.db.comments.push({
        id: uid('cmt'),
        organizationId: this.user.organizationId,
        projectId: m.projectId,
        authorId: this.user.id,
        authorName: this.user.fullName,
        body: `(voix) ${voiceTranscript}`,
        createdAt: nowIso(),
      });
    }

    const project = this.db.projects.find((p) => p.id === m.projectId);

    this.audit('update', 'mission', m.id, `Mission completed: ${m.title}`);
    this.pushTimeline({
      type: 'mission_completed',
      projectId: m.projectId,
      propertyId: project?.propertyId,
      title: `Mission terminée : ${m.title}`,
    });

    this.notify(
      adminsOf(this.db, this.user.organizationId),
      'Mission terminée',
      `${this.user.fullName} a terminé la mission « ${m.title} ».`,
      'info',
      `/projects?focus=${m.projectId}`,
    );
    return cloneDeep(m);
  }

  // ─── documents ───────────────────────────────────────────────────────
  async listDocuments() {
    return cloneDeep([...this.org(this.db.documents)].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }

  async uploadDocument(input: {
    file: File | null;
    name: string;
    kind: DocumentRecord['kind'];
    propertyId?: string;
    projectId?: string;
    dataUrl?: string;
  }) {
    let ocr: DocumentRecord['ocr'] = undefined;
    let url = input.dataUrl ?? '#';
    let sizeBytes = 0;
    let mimeType = 'application/octet-stream';

    if (input.file) {
      sizeBytes = input.file.size;
      mimeType = input.file.type || mimeType;
    }

    // OCR simulation (demo): derive metadata from filename patterns.
    const name = input.name;
    const isInvoice = input.kind === 'invoice' || /facture|invoice/i.test(name);
    if (isInvoice) {
      const amountMatch = name.match(/(\d+([.,]\d{1,2})?)\s*(€|eur)?/i);
      const amount = amountMatch ? parseFloat(amountMatch[1].replace(',', '.')) : undefined;
      ocr = {
        issuer: name.replace(/\.pdf$|\.jpe?g$|\.png$/i, '').trim() || undefined,
        amountCents: amount ? Math.round(amount * 100) : undefined,
        date: nowIso(),
        reference: `REF-${Math.floor(1000 + Math.random() * 9000)}`,
      };
    }

    const doc: DocumentRecord = {
      id: uid('doc'),
      organizationId: this.user.organizationId,
      propertyId: input.propertyId,
      projectId: input.projectId,
      uploadedById: this.user.id,
      name,
      kind: input.kind,
      mimeType,
      sizeBytes,
      url,
      ocr,
      createdAt: nowIso(),
    };
    this.db.documents.unshift(doc);
    this.audit('create', 'document', doc.id, name);
    this.pushTimeline({ type: 'document_added', propertyId: input.propertyId, projectId: input.projectId, title: `Document ajouté : ${name}` });
    return cloneDeep(doc);
  }

  // ─── finance ─────────────────────────────────────────────────────────
  async listFinance() {
    return cloneDeep([...this.org(this.db.finance)].sort((a, b) => b.date.localeCompare(a.date)));
  }

  async createFinanceEntry(input: Partial<FinanceEntry>) {
    const entry: FinanceEntry = {
      id: uid('fin'),
      organizationId: this.user.organizationId,
      propertyId: input.propertyId ?? '',
      projectId: input.projectId,
      type: input.type ?? 'expense',
      label: input.label ?? 'Dépense',
      amountCents: input.amountCents ?? 0,
      date: input.date ?? nowIso(),
      documentId: input.documentId,
      createdAt: nowIso(),
    };
    this.db.finance.unshift(entry);
    this.audit('create', 'finance', entry.id, `${entry.label} ${entry.amountCents / 100}€`);
    this.pushTimeline({
      type: 'finance_added',
      propertyId: entry.propertyId,
      projectId: entry.projectId,
      title: `${entry.type === 'income' ? 'Revenu' : 'Dépense'} : ${entry.label} (${entry.amountCents / 100} €)`,
    });
    return cloneDeep(entry);
  }

  // ─── timeline ────────────────────────────────────────────────────────
  async listTimeline(filter?: { propertyId?: string; projectId?: string }) {
    let rows = this.org(this.db.timeline);
    if (filter?.propertyId) rows = rows.filter((e) => e.propertyId === filter.propertyId);
    if (filter?.projectId) rows = rows.filter((e) => e.projectId === filter.projectId);
    return cloneDeep([...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }

  // ─── comments ────────────────────────────────────────────────────────
  async listComments(filter?: { propertyId?: string; projectId?: string }) {
    let rows = this.org(this.db.comments);
    if (filter?.propertyId) rows = rows.filter((c) => c.propertyId === filter.propertyId);
    if (filter?.projectId) rows = rows.filter((c) => c.projectId === filter.projectId);
    return cloneDeep([...rows].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
  }

  async addComment(body: string, ref: { propertyId?: string; projectId?: string }) {
    const comment: Comment = {
      id: uid('cmt'),
      organizationId: this.user.organizationId,
      propertyId: ref.propertyId,
      projectId: ref.projectId,
      authorId: this.user.id,
      authorName: this.user.fullName,
      body,
      createdAt: nowIso(),
    };
    this.db.comments.push(comment);
    this.pushTimeline({ type: 'comment_added', propertyId: ref.propertyId, projectId: ref.projectId, title: `Commentaire de ${this.user.fullName}` });
    return cloneDeep(comment);
  }

  // ─── reports ─────────────────────────────────────────────────────────
  async listReports() {
    return cloneDeep([...this.org(this.db.reports)].sort((a, b) => b.generatedAt.localeCompare(a.generatedAt)));
  }

  async generateReport(propertyId?: string) {
    const report = buildReport({
      properties: this.scopeProperties(),
      projects: this.scopeProjects(),
      finance: this.org(this.db.finance),
      documents: this.org(this.db.documents),
      timeline: this.org(this.db.timeline),
      generatedById: this.user.id,
      organizationId: this.user.organizationId,
      propertyId,
    });
    this.db.reports.unshift(report);
    this.audit('create', 'report', report.id, report.title);
    this.pushTimeline({ type: 'report_generated', propertyId, title: `Rapport généré : ${report.title}` });
    return cloneDeep(report);
  }

  // ─── notifications ───────────────────────────────────────────────────
  async listNotifications() {
    return cloneDeep(
      [...this.org(this.db.notifications)]
        .filter((n) => n.userId === this.user.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  }

  async markNotificationRead(id: string) {
    const n = this.db.notifications.find((x) => x.id === id && x.userId === this.user.id);
    if (n) n.read = true;
  }

  async markAllNotificationsRead() {
    for (const n of this.db.notifications) {
      if (n.userId === this.user.id) n.read = true;
    }
  }

  // ─── users & audit ───────────────────────────────────────────────────
  async listUsers() {
    if (this.user.role !== 'admin') return [cloneDeep(this.user)];
    return cloneDeep(this.org(this.db.users));
  }

  async listAudit() {
    if (this.user.role !== 'admin') return [];
    return cloneDeep([...this.org(this.db.audit)].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }

  // ─── AI & search ─────────────────────────────────────────────────────
  async askAi(question: string): Promise<{ message: AiMessageType }> {
    this.audit('ai_query', 'ai', undefined, question);
    const data = {
      properties: this.scopeProperties(),
      projects: this.scopeProjects(),
      documents: this.org(this.db.documents),
      finance: this.org(this.db.finance),
      timeline: this.org(this.db.timeline),
    };
    const answer = composeGroundedAnswer(question, data, 'fr');
    const message: AiMessageType = {
      id: uid('ai'),
      role: 'assistant',
      content: answer.confidence === 'grounded' ? answer.content : NO_DATA_RESPONSE,
      citations: answer.citations,
      confidence: answer.confidence,
      createdAt: nowIso(),
    };
    return { message };
  }

  async weeklyBrief(): Promise<WeeklyBrief> {
    return composeWeeklyBrief({
      properties: this.scopeProperties(),
      projects: this.scopeProjects(),
      documents: this.org(this.db.documents),
      finance: this.org(this.db.finance),
      timeline: this.org(this.db.timeline),
    });
  }

  async search(q: string) {
    return searchPortfolio(q, {
      properties: this.scopeProperties(),
      projects: this.scopeProjects(),
      documents: this.org(this.db.documents),
      finance: this.org(this.db.finance),
      timeline: this.org(this.db.timeline),
      comments: this.org(this.db.comments),
    });
  }

  async healthScores() {
    const out: Record<string, number> = {};
    for (const p of this.scopeProperties()) out[p.id] = computeHealthScore(p).total;
    return out;
  }
}

function adminsOf(db: typeof demoDb, organizationId: string): string[] {
  return db.users.filter((u) => u.organizationId === organizationId && u.role === 'admin').map((u) => u.id);
}
