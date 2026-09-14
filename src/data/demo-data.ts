import type { Organization, AppUser, Property, Project, Task, Mission, DocumentRecord, FinanceEntry, TimelineEvent, Report, Notification, AuditEntry, Comment, WeeklyBrief } from '@/types';

export type DemoData = {
  organization: Organization;
  users: AppUser[];
  properties: Property[];
  projects: Project[];
  tasks: Task[];
  missions: Mission[];
  documents: DocumentRecord[];
  finance: FinanceEntry[];
  timeline: TimelineEvent[];
  reports: Report[];
  notifications: Notification[];
  audit: AuditEntry[];
  comments: Comment[];
};

import { buildDemoData } from './build-demo-data';
export const demoDb: DemoData = buildDemoData();
