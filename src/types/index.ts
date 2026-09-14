// ─── Identity & tenancy ────────────────────────────────────────────────
export type Role = 'admin' | 'client' | 'partner' | 'viewer';

export type AppUser = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  organizationId: string;
  avatarUrl?: string;
  phone?: string;
};

export type Organization = {
  id: string;
  name: string;
  slug: string;
};

// ─── Properties ────────────────────────────────────────────────────────
export type PropertyType = 'house' | 'apartment' | 'building' | 'land' | 'commercial';
export type ComplianceStatus = 'ok' | 'expiring_soon' | 'missing' | 'expired';
export type RentalStatus = 'occupied' | 'vacant' | 'works';

export type Property = {
  id: string;
  organizationId: string;
  clientId: string;
  name: string;
  address: string;
  city: string;
  postalCode: string;
  country: string;
  type: PropertyType;
  surfaceM2: number;
  rooms?: number;
  yearBuilt?: number;
  currentValue: number;
  monthlyRent?: number;
  monthlyCharges?: number;
  annualYieldPct?: number;
  pebScore?: string; // A..G
  pebValidUntil?: string; // ISO date
  electricalCertValidUntil?: string;
  insuranceValidUntil?: string;
  rentalStatus: RentalStatus;
  photoUrls: string[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
};

// ─── Projects & missions ───────────────────────────────────────────────
export type ProjectStatus = 'todo' | 'in_progress' | 'validation' | 'done';
export type Project = {
  id: string;
  organizationId: string;
  propertyId: string;
  title: string;
  description?: string;
  status: ProjectStatus;
  budgetCents: number;
  spentCents: number;
  progressPct: number;
  partnerIds: string[];
  dueDate?: string;
  createdAt: string;
  updatedAt: string;
};

export type Task = {
  id: string;
  organizationId: string;
  projectId: string;
  title: string;
  done: boolean;
  assigneeId?: string;
  order: number;
  completedAt?: string;
};

export type Mission = {
  id: string;
  organizationId: string;
  projectId: string;
  partnerId: string;
  title: string;
  scheduledFor?: string;
  status: 'assigned' | 'in_progress' | 'completed';
  completedAt?: string;
  createdAt: string;
};

// ─── Documents ─────────────────────────────────────────────────────────
export type DocumentKind =
  | 'invoice'
  | 'contract'
  | 'certificate'
  | 'insurance'
  | 'photo'
  | 'report'
  | 'plan'
  | 'other';

export type OcrMeta = {
  issuer?: string;
  amountCents?: number;
  date?: string;
  reference?: string;
};

export type DocumentRecord = {
  id: string;
  organizationId: string;
  propertyId?: string;
  projectId?: string;
  uploadedById: string;
  name: string;
  kind: DocumentKind;
  mimeType: string;
  sizeBytes: number;
  url: string;
  ocr?: OcrMeta;
  createdAt: string;
};

// ─── Finance ───────────────────────────────────────────────────────────
export type FinanceEntry = {
  id: string;
  organizationId: string;
  propertyId: string;
  projectId?: string;
  type: 'income' | 'expense';
  label: string;
  amountCents: number;
  date: string;
  documentId?: string;
  createdAt: string;
};

// ─── Timeline (immutable journal) ──────────────────────────────────────
export type TimelineEventType =
  | 'property_created'
  | 'project_created'
  | 'project_status_changed'
  | 'task_completed'
  | 'mission_completed'
  | 'document_added'
  | 'comment_added'
  | 'finance_added'
  | 'report_generated'
  | 'ai_note'
  | 'alert';

export type TimelineEvent = {
  id: string;
  organizationId: string;
  propertyId?: string;
  projectId?: string;
  type: TimelineEventType;
  actorId?: string;
  actorName?: string;
  title: string;
  detail?: string;
  payload?: Record<string, unknown>;
  createdAt: string;
};

// ─── Reports ───────────────────────────────────────────────────────────
export type Report = {
  id: string;
  organizationId: string;
  propertyId?: string;
  title: string;
  periodStart: string;
  periodEnd: string;
  generatedById: string;
  generatedAt: string;
  summary: string;
  aiHighlights: string[];
  metrics: {
    properties?: number;
    activeProjects?: number;
    totalIncomeCents?: number;
    totalExpenseCents?: number;
    occupancyPct?: number;
    healthScore?: number;
  };
};

// ─── Notifications & audit ─────────────────────────────────────────────
export type Notification = {
  id: string;
  organizationId: string;
  userId: string;
  title: string;
  body: string;
  read: boolean;
  severity: 'info' | 'warning' | 'critical';
  link?: string;
  createdAt: string;
};

export type AuditEntry = {
  id: string;
  organizationId: string;
  actorId?: string;
  actorName?: string;
  action: string;
  entity: string;
  entityId?: string;
  detail?: string;
  ip?: string;
  createdAt: string;
};

export type AuditAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'login'
  | 'logout'
  | 'role_change'
  | 'export'
  | 'ai_query';

// ─── Comments ──────────────────────────────────────────────────────────
export type Comment = {
  id: string;
  organizationId: string;
  propertyId?: string;
  projectId?: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
};

// ─── AI ────────────────────────────────────────────────────────────────
export type AiCitation = {
  type: 'property' | 'document' | 'project' | 'finance' | 'timeline' | 'alert';
  id: string;
  label: string;
};

export type AiMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: AiCitation[];
  confidence?: 'grounded' | 'no_data' | 'uncertain';
  createdAt: string;
};

export type WeeklyBrief = {
  periodStart: string;
  periodEnd: string;
  priorities: { title: string; why: string; severity: 'critical' | 'warning' | 'info' }[];
  missingDocs: string[];
  unusualSpend: { label: string; amountCents: number; deviationPct: number }[];
  expiringCertificates: string[];
  summary: string;
};

// ─── Health score ──────────────────────────────────────────────────────
export type HealthScoreBreakdown = {
  criterion: string;
  label: string;
  weight: number;
  score: number; // 0..1
  passed: boolean;
};

export type HealthScore = {
  total: number; // 0..100
  grade: 'excellent' | 'good' | 'fair' | 'poor' | 'critical';
  breakdown: HealthScoreBreakdown[];
};

// ─── Realtime event bus ────────────────────────────────────────────────
export type RealtimeEvent =
  | { kind: 'timeline'; event: TimelineEvent }
  | { kind: 'notification'; event: Notification }
  | { kind: 'project'; event: Project }
  | { kind: 'finance'; event: FinanceEntry }
  | { kind: 'document'; event: DocumentRecord };

// ─── Helpers ───────────────────────────────────────────────────────────
export { euros } from '@/lib/utils';
