import type {
  AppUser, Comment, DocumentRecord, FinanceEntry, Notification, Property,
  Project, Report, Task, TimelineEvent, Mission, AuditEntry, Role, ProjectStatus,
} from '@/types';
import type { WeeklyBrief } from '@/types';
import type { SearchHit } from '@/lib/ai-engine';

/**
 * The UI never queries the database directly — it always goes through a DataProvider.
 * Two implementations: DemoDataProvider (bundled, local) and SupabaseDataProvider (production).
 * Every method is organization-scoped by contract; implementations enforce it.
 */
export interface DataProvider {
  // Properties
  listProperties(): Promise<Property[]>;
  getProperty(id: string): Promise<Property | null>;
  createProperty(input: Partial<Property>): Promise<Property>;
  updateProperty(id: string, patch: Partial<Property>): Promise<Property>;
  deleteProperty(id: string): Promise<void>;

  // Projects & tasks
  listProjects(): Promise<Project[]>;
  getProject(id: string): Promise<Project | null>;
  createProject(input: Partial<Project>): Promise<Project>;
  updateProject(id: string, patch: Partial<Project>): Promise<Project>;
  setProjectStatus(id: string, status: ProjectStatus): Promise<Project>;
  listTasks(projectId: string): Promise<Task[]>;
  createTask(projectId: string, title: string, assigneeId?: string): Promise<Task>;
  toggleTask(taskId: string): Promise<Task>;

  // Missions (partner field app)
  listMyMissions(): Promise<Mission[]>;
  completeMission(missionId: string, photoDataUrl?: string, voiceTranscript?: string): Promise<Mission>;

  // Documents
  listDocuments(): Promise<DocumentRecord[]>;
  uploadDocument(input: {
    file: File | null;
    name: string;
    kind: DocumentRecord['kind'];
    propertyId?: string;
    projectId?: string;
    dataUrl?: string;
  }): Promise<DocumentRecord>;

  // Finance
  listFinance(): Promise<FinanceEntry[]>;
  createFinanceEntry(input: Partial<FinanceEntry>): Promise<FinanceEntry>;

  // Timeline
  listTimeline(filter?: { propertyId?: string; projectId?: string }): Promise<TimelineEvent[]>;

  // Comments
  listComments(filter?: { propertyId?: string; projectId?: string }): Promise<Comment[]>;
  addComment(body: string, ref: { propertyId?: string; projectId?: string }): Promise<Comment>;

  // Reports
  listReports(): Promise<Report[]>;
  generateReport(propertyId?: string): Promise<Report>;

  // Notifications
  listNotifications(): Promise<Notification[]>;
  markNotificationRead(id: string): Promise<void>;
  markAllNotificationsRead(): Promise<void>;

  // Users & audit (admin)
  listUsers(): Promise<AppUser[]>;
  listAudit(): Promise<AuditEntry[]>;

  // AI & search
  askAi(question: string): Promise<{ message: AiMessageType }>;
  weeklyBrief(): Promise<WeeklyBrief>;
  search(q: string): Promise<SearchHit[]>;

  // Health scores (batch, for cards)
  healthScores(): Promise<Record<string, number>>;
}

// Avoid circular import at type level
export type AiMessageType = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: import('@/types').AiCitation[];
  confidence?: import('@/types').AiMessage['confidence'];
  createdAt: string;
};
