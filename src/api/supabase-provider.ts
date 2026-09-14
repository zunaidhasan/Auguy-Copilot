import type { DataProvider, AiMessageType } from './provider';
import type {
  AppUser, AuditEntry, Comment, DocumentRecord, FinanceEntry, Mission,
  Notification, Property, Project, ProjectStatus, Report, Task, TimelineEvent,
} from '@/types';
import type { WeeklyBrief } from '@/types';
import type { SearchHit } from '@/lib/ai-engine';
import { requireSupabase } from '@/lib/supabase';
import { NO_DATA_RESPONSE } from '@/lib/ai-guard';
import { uid, nowIso } from '@/lib/utils';

type SessionInfo = { user: AppUser; organizationId: string };

/**
 * Production DataProvider backed by Supabase Postgres.
 * Row Level Security is the primary isolation layer; this provider additionally
 * scopes reads by organization for defense in depth. AI calls go through the
 * `ai-chat` Edge Function (server-held OPENAI_API_KEY, grounding enforced).
 */
export class SupabaseDataProvider implements DataProvider {
  private sb = requireSupabase();
  private user: AppUser;

  constructor(user: AppUser) {
    this.user = user;
  }

  private get orgId(): string {
    return this.user.organizationId;
  }

  private async fn<T>(name: string, body: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.sb.functions.invoke(name, { body });
    if (error) throw new Error(error.message);
    return data as T;
  }

  private mapProperty = (r: any): Property => ({
    id: r.id,
    organizationId: r.organization_id,
    clientId: r.client_id,
    name: r.name,
    address: r.address,
    city: r.city,
    postalCode: r.postal_code,
    country: r.country,
    type: r.type,
    surfaceM2: r.surface_m2,
    rooms: r.rooms,
    yearBuilt: r.year_built,
    currentValue: r.current_value_cents,
    monthlyRent: r.monthly_rent_cents,
    monthlyCharges: r.monthly_charges_cents,
    annualYieldPct: r.annual_yield_pct,
    pebScore: r.peb_score,
    pebValidUntil: r.peb_valid_until,
    electricalCertValidUntil: r.electrical_cert_valid_until,
    insuranceValidUntil: r.insurance_valid_until,
    rentalStatus: r.rental_status,
    photoUrls: r.photo_urls ?? [],
    notes: r.notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  });

  private mapProject = (r: any): Project => ({
    id: r.id,
    organizationId: r.organization_id,
    propertyId: r.property_id,
    title: r.title,
    description: r.description,
    status: r.status,
    budgetCents: r.budget_cents,
    spentCents: r.spent_cents,
    progressPct: r.progress_pct,
    partnerIds: r.partner_ids ?? [],
    dueDate: r.due_date,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  });

  private mapDocument = (r: any): DocumentRecord => ({
    id: r.id,
    organizationId: r.organization_id,
    propertyId: r.property_id,
    projectId: r.project_id,
    uploadedById: r.uploaded_by_id,
    name: r.name,
    kind: r.kind,
    mimeType: r.mime_type,
    sizeBytes: r.size_bytes,
    url: r.url,
    ocr: r.issuer || r.amount_cents || r.doc_date || r.reference
      ? { issuer: r.issuer, amountCents: r.amount_cents, date: r.doc_date, reference: r.reference }
      : undefined,
    createdAt: r.created_at,
  });

  // ─── Properties ─────────────────────────────────────────────────────
  async listProperties(): Promise<Property[]> {
    const { data, error } = await this.sb
      .from('properties').select('*').eq('organization_id', this.orgId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map(this.mapProperty);
  }

  async getProperty(id: string): Promise<Property | null> {
    const { data, error } = await this.sb
      .from('properties').select('*').eq('id', id).eq('organization_id', this.orgId).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? this.mapProperty(data) : null;
  }

  async createProperty(input: Partial<Property>): Promise<Property> {
    const insert = {
      organization_id: this.orgId,
      client_id: input.clientId ?? this.user.id,
      name: input.name ?? 'Nouveau bien',
      address: input.address ?? '',
      city: input.city ?? '',
      postal_code: input.postalCode ?? '',
      country: input.country ?? 'Belgique',
      type: input.type ?? 'apartment',
      surface_m2: input.surfaceM2 ?? 0,
      rooms: input.rooms,
      year_built: input.yearBuilt,
      current_value_cents: input.currentValue ?? 0,
      monthly_rent_cents: input.monthlyRent,
      monthly_charges_cents: input.monthlyCharges,
      annual_yield_pct: input.annualYieldPct,
      peb_score: input.pebScore,
      peb_valid_until: input.pebValidUntil,
      electrical_cert_valid_until: input.electricalCertValidUntil,
      insurance_valid_until: input.insuranceValidUntil,
      rental_status: input.rentalStatus ?? 'vacant',
      photo_urls: input.photoUrls ?? [],
      notes: input.notes,
    };
    const { data, error } = await this.sb.from('properties').insert(insert).select().single();
    if (error) throw new Error(error.message);
    return this.mapProperty(data);
  }

  async updateProperty(id: string, patch: Partial<Property>): Promise<Property> {
    const u: Record<string, unknown> = {};
    if (patch.name !== undefined) u.name = patch.name;
    if (patch.address !== undefined) u.address = patch.address;
    if (patch.city !== undefined) u.city = patch.city;
    if (patch.postalCode !== undefined) u.postal_code = patch.postalCode;
    if (patch.country !== undefined) u.country = patch.country;
    if (patch.type !== undefined) u.type = patch.type;
    if (patch.surfaceM2 !== undefined) u.surface_m2 = patch.surfaceM2;
    if (patch.rooms !== undefined) u.rooms = patch.rooms;
    if (patch.yearBuilt !== undefined) u.year_built = patch.yearBuilt;
    if (patch.currentValue !== undefined) u.current_value_cents = patch.currentValue;
    if (patch.monthlyRent !== undefined) u.monthly_rent_cents = patch.monthlyRent;
    if (patch.monthlyCharges !== undefined) u.monthly_charges_cents = patch.monthlyCharges;
    if (patch.annualYieldPct !== undefined) u.annual_yield_pct = patch.annualYieldPct;
    if (patch.pebScore !== undefined) u.peb_score = patch.pebScore;
    if (patch.pebValidUntil !== undefined) u.peb_valid_until = patch.pebValidUntil;
    if (patch.electricalCertValidUntil !== undefined) u.electrical_cert_valid_until = patch.electricalCertValidUntil;
    if (patch.insuranceValidUntil !== undefined) u.insurance_valid_until = patch.insuranceValidUntil;
    if (patch.rentalStatus !== undefined) u.rental_status = patch.rentalStatus;
    if (patch.photoUrls !== undefined) u.photo_urls = patch.photoUrls;
    if (patch.notes !== undefined) u.notes = patch.notes;
    if (patch.clientId !== undefined) u.client_id = patch.clientId;

    const { data, error } = await this.sb
      .from('properties').update(u).eq('id', id).eq('organization_id', this.orgId).select().single();
    if (error) throw new Error(error.message);
    return this.mapProperty(data);
  }

  async deleteProperty(id: string): Promise<void> {
    const { error } = await this.sb.from('properties').delete().eq('id', id).eq('organization_id', this.orgId);
    if (error) throw new Error(error.message);
  }

  // ─── Projects & tasks ───────────────────────────────────────────────
  async listProjects(): Promise<Project[]> {
    const { data, error } = await this.sb
      .from('projects').select('*').eq('organization_id', this.orgId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map(this.mapProject);
  }

  async getProject(id: string): Promise<Project | null> {
    const { data, error } = await this.sb
      .from('projects').select('*').eq('id', id).eq('organization_id', this.orgId).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? this.mapProject(data) : null;
  }

  async createProject(input: Partial<Project>): Promise<Project> {
    const { data, error } = await this.sb.from('projects').insert({
      organization_id: this.orgId,
      property_id: input.propertyId ?? '',
      title: input.title ?? 'Nouveau chantier',
      description: input.description,
      budget_cents: input.budgetCents ?? 0,
      partner_ids: input.partnerIds ?? [],
      due_date: input.dueDate,
    }).select().single();
    if (error) throw new Error(error.message);
    return this.mapProject(data);
  }

  async updateProject(id: string, patch: Partial<Project>): Promise<Project> {
    const u: Record<string, unknown> = {};
    if (patch.title !== undefined) u.title = patch.title;
    if (patch.description !== undefined) u.description = patch.description;
    if (patch.budgetCents !== undefined) u.budget_cents = patch.budgetCents;
    if (patch.spentCents !== undefined) u.spent_cents = patch.spentCents;
    if (patch.progressPct !== undefined) u.progress_pct = patch.progressPct;
    if (patch.partnerIds !== undefined) u.partner_ids = patch.partnerIds;
    if (patch.dueDate !== undefined) u.due_date = patch.dueDate;
    const { data, error } = await this.sb
      .from('projects').update(u).eq('id', id).eq('organization_id', this.orgId).select().single();
    if (error) throw new Error(error.message);
    return this.mapProject(data);
  }

  async setProjectStatus(id: string, status: ProjectStatus): Promise<Project> {
    const { data, error } = await this.sb
      .from('projects').update({ status }).eq('id', id).eq('organization_id', this.orgId).select().single();
    if (error) throw new Error(error.message);
    return this.mapProject(data);
  }

  async listTasks(projectId: string): Promise<Task[]> {
    const { data, error } = await this.sb
      .from('tasks').select('*').eq('project_id', projectId).eq('organization_id', this.orgId)
      .order('order');
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => ({
      id: r.id, organizationId: r.organization_id, projectId: r.project_id,
      title: r.title, done: r.done, assigneeId: r.assignee_id, order: r.order,
      completedAt: r.completed_at,
    }));
  }

  async createTask(projectId: string, title: string, assigneeId?: string): Promise<Task> {
    const { data, error } = await this.sb.from('tasks').insert({
      organization_id: this.orgId, project_id: projectId, title, assignee_id: assigneeId,
    }).select().single();
    if (error) throw new Error(error.message);
    return {
      id: data.id, organizationId: data.organization_id, projectId: data.project_id,
      title: data.title, done: data.done, assigneeId: data.assignee_id, order: data.order,
      completedAt: data.completed_at,
    };
  }

  async toggleTask(taskId: string): Promise<Task> {
    const { data: current } = await this.sb.from('tasks').select('done').eq('id', taskId).single();
    const { data, error } = await this.sb.from('tasks').update({
      done: !current?.done, completed_at: !current?.done ? nowIso() : null,
    }).eq('id', taskId).eq('organization_id', this.orgId).select().single();
    if (error) throw new Error(error.message);
    return {
      id: data.id, organizationId: data.organization_id, projectId: data.project_id,
      title: data.title, done: data.done, assigneeId: data.assignee_id, order: data.order,
      completedAt: data.completed_at,
    };
  }

  // ─── Missions (partner) ─────────────────────────────────────────────
  async listMyMissions(): Promise<Mission[]> {
    const { data, error } = await this.sb
      .from('missions').select('*').eq('partner_id', this.user.id).eq('organization_id', this.orgId)
      .order('scheduled_for', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => ({
      id: r.id, organizationId: r.organization_id, projectId: r.project_id,
      partnerId: r.partner_id, title: r.title, scheduledFor: r.scheduled_for,
      status: r.status, completedAt: r.completed_at, createdAt: r.created_at,
    }));
  }

  async completeMission(missionId: string, photoDataUrl?: string, voiceTranscript?: string): Promise<Mission> {
    return this.fn('mission-complete', { missionId, photoDataUrl, voiceTranscript });
  }

  // ─── Documents ──────────────────────────────────────────────────────
  async listDocuments(): Promise<DocumentRecord[]> {
    const { data, error } = await this.sb
      .from('documents').select('*').eq('organization_id', this.orgId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map(this.mapDocument);
  }

  async uploadDocument(input: {
    file: File | null; name: string; kind: DocumentRecord['kind'];
    propertyId?: string; projectId?: string; dataUrl?: string;
  }): Promise<DocumentRecord> {
    let url = '#';
    let sizeBytes = 0;
    let mimeType = 'application/octet-stream';

    if (input.file) {
      const path = `${this.orgId}/${uid('doc')}-${input.name}`;
      const { error: upErr } = await this.sb.storage.from('documents').upload(path, input.file as File, {
        cacheControl: '3600', upsert: false,
      });
      if (upErr) throw new Error(upErr.message);
      url = path;
      sizeBytes = input.file.size;
      mimeType = input.file.type || mimeType;
    } else if (input.dataUrl) {
      url = input.dataUrl; // client already holds the data (photo flow via edge function)
    }

    const { data, error } = await this.sb.from('documents').insert({
      organization_id: this.orgId,
      property_id: input.propertyId,
      project_id: input.projectId,
      uploaded_by_id: this.user.id,
      name: input.name,
      kind: input.kind,
      mime_type: mimeType,
      size_bytes: sizeBytes,
      url,
    }).select().single();
    if (error) throw new Error(error.message);

    // Fire-and-forget OCR (Edge Function processes async; never blocks upload <10s target)
    this.fn('process-ocr', { documentId: data.id }).catch(() => undefined);

    return this.mapDocument(data);
  }

  // ─── Finance ────────────────────────────────────────────────────────
  async listFinance(): Promise<FinanceEntry[]> {
    const { data, error } = await this.sb
      .from('finance_entries').select('*').eq('organization_id', this.orgId)
      .order('date', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => ({
      id: r.id, organizationId: r.organization_id, propertyId: r.property_id,
      projectId: r.project_id, type: r.type, label: r.label, amountCents: r.amount_cents,
      date: r.date, documentId: r.document_id, createdAt: r.created_at,
    }));
  }

  async createFinanceEntry(input: Partial<FinanceEntry>): Promise<FinanceEntry> {
    const { data, error } = await this.sb.from('finance_entries').insert({
      organization_id: this.orgId,
      property_id: input.propertyId ?? '',
      project_id: input.projectId,
      type: input.type ?? 'expense',
      label: input.label ?? 'Dépense',
      amount_cents: input.amountCents ?? 0,
      date: input.date ?? nowIso(),
      document_id: input.documentId,
    }).select().single();
    if (error) throw new Error(error.message);
    return {
      id: data.id, organizationId: data.organization_id, propertyId: data.property_id,
      projectId: data.project_id, type: data.type, label: data.label,
      amountCents: data.amount_cents, date: data.date, documentId: data.document_id,
      createdAt: data.created_at,
    };
  }

  // ─── Timeline / comments ────────────────────────────────────────────
  async listTimeline(filter?: { propertyId?: string; projectId?: string }): Promise<TimelineEvent[]> {
    let q = this.sb.from('timeline_events').select('*').eq('organization_id', this.orgId);
    if (filter?.propertyId) q = q.eq('property_id', filter.propertyId);
    if (filter?.projectId) q = q.eq('project_id', filter.projectId);
    const { data, error } = await q.order('created_at', { ascending: false }).limit(200);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => ({
      id: r.id, organizationId: r.organization_id, propertyId: r.property_id,
      projectId: r.project_id, type: r.type, actorId: r.actor_id, actorName: r.actor_name,
      title: r.title, detail: r.detail, payload: r.payload, createdAt: r.created_at,
    }));
  }

  async listComments(filter?: { propertyId?: string; projectId?: string }): Promise<Comment[]> {
    let q = this.sb.from('comments').select('*').eq('organization_id', this.orgId);
    if (filter?.propertyId) q = q.eq('property_id', filter.propertyId);
    if (filter?.projectId) q = q.eq('project_id', filter.projectId);
    const { data, error } = await q.order('created_at', { ascending: true }).limit(200);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => ({
      id: r.id, organizationId: r.organization_id, propertyId: r.property_id,
      projectId: r.project_id, authorId: r.author_id, authorName: r.author_name,
      body: r.body, createdAt: r.created_at,
    }));
  }

  async addComment(body: string, ref: { propertyId?: string; projectId?: string }): Promise<Comment> {
    const { data, error } = await this.sb.from('comments').insert({
      organization_id: this.orgId,
      property_id: ref.propertyId,
      project_id: ref.projectId,
      author_id: this.user.id,
      author_name: this.user.fullName,
      body,
    }).select().single();
    if (error) throw new Error(error.message);
    return {
      id: data.id, organizationId: data.organization_id, propertyId: data.property_id,
      projectId: data.project_id, authorId: data.author_id, authorName: data.author_name,
      body: data.body, createdAt: data.created_at,
    };
  }

  // ─── Reports ────────────────────────────────────────────────────────
  async listReports(): Promise<Report[]> {
    const { data, error } = await this.sb
      .from('reports').select('*').eq('organization_id', this.orgId)
      .order('generated_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => ({
      id: r.id, organizationId: r.organization_id, propertyId: r.property_id,
      title: r.title, periodStart: r.period_start, periodEnd: r.period_end,
      generatedById: r.generated_by_id, generatedAt: r.generated_at,
      summary: r.summary, aiHighlights: r.ai_highlights ?? [], metrics: r.metrics,
    }));
  }

  async generateReport(propertyId?: string): Promise<Report> {
    return this.fn('generate-report', { propertyId });
  }

  // ─── Notifications / users / audit ──────────────────────────────────
  async listNotifications(): Promise<Notification[]> {
    const { data, error } = await this.sb
      .from('notifications').select('*').eq('user_id', this.user.id).eq('organization_id', this.orgId)
      .order('created_at', { ascending: false }).limit(100);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => ({
      id: r.id, organizationId: r.organization_id, userId: r.user_id, title: r.title,
      body: r.body, read: r.read, severity: r.severity, link: r.link, createdAt: r.created_at,
    }));
  }

  async markNotificationRead(id: string): Promise<void> {
    const { error } = await this.sb.from('notifications').update({ read: true }).eq('id', id).eq('user_id', this.user.id);
    if (error) throw new Error(error.message);
  }

  async markAllNotificationsRead(): Promise<void> {
    const { error } = await this.sb.from('notifications').update({ read: true }).eq('user_id', this.user.id).eq('read', false);
    if (error) throw new Error(error.message);
  }

  async listUsers(): Promise<AppUser[]> {
    const { data, error } = await this.sb.from('profiles').select('*').eq('organization_id', this.orgId);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => ({
      id: r.id, email: r.email, fullName: r.full_name, role: r.role,
      organizationId: r.organization_id, avatarUrl: r.avatar_url, phone: r.phone,
    }));
  }

  async listAudit(): Promise<AuditEntry[]> {
    if (this.user.role !== 'admin') return [];
    const { data, error } = await this.sb
      .from('audit_log').select('*').eq('organization_id', this.orgId)
      .order('created_at', { ascending: false }).limit(300);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => ({
      id: r.id, organizationId: r.organization_id, actorId: r.actor_id, actorName: r.actor_name,
      action: r.action, entity: r.entity, entityId: r.entity_id, detail: r.detail,
      ip: r.ip, createdAt: r.created_at,
    }));
  }

  // ─── AI & search ────────────────────────────────────────────────────
  async askAi(question: string): Promise<{ message: AiMessageType }> {
    const res = await this.fn<{ content: string; citations: import('@/types').AiCitation[]; confidence: import('@/types').AiMessage['confidence'] }>('ai-chat', {
      question,
    });
    return {
      message: {
        id: uid('ai'), role: 'assistant', content: res.content,
        citations: res.citations, confidence: res.confidence, createdAt: nowIso(),
      },
    };
  }

  async weeklyBrief(): Promise<WeeklyBrief> {
    return this.fn('weekly-brief', {});
  }

  async search(q: string): Promise<SearchHit[]> {
    if (!q.trim()) return [];
    const res = await this.fn<{ hits: SearchHit[] }>('unified-search', { query: q });
    return res.hits ?? [];
  }

  async healthScores(): Promise<Record<string, number>> {
    // Health score is computed from fields already on the row; batch-compute client-side
    // (identical pure function as demo mode — single source of truth).
    const { computeHealthScore } = await import('@/lib/health-score');
    const props = await this.listProperties();
    const out: Record<string, number> = {};
    for (const p of props) out[p.id] = computeHealthScore(p).total;
    return out;
  }
}
