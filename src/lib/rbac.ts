import type { AppUser, Role } from '@/types';

export type Permission =
  | 'dashboard.view'
  | 'property.view'
  | 'property.create'
  | 'property.update'
  | 'property.delete'
  | 'project.view'
  | 'project.create'
  | 'project.update'
  | 'project.delete'
  | 'task.create'
  | 'task.update'
  | 'mission.view'
  | 'mission.complete'
  | 'document.view'
  | 'document.upload'
  | 'comment.create'
  | 'finance.view'
  | 'finance.create'
  | 'partner.view'
  | 'partner.invite'
  | 'report.view'
  | 'report.generate'
  | 'ai.chat'
  | 'notification.view'
  | 'settings.manage'
  | 'users.manage'
  | 'audit.view';

const ALL: Permission[] = [
  'dashboard.view', 'property.view', 'property.create', 'property.update', 'property.delete',
  'project.view', 'project.create', 'project.update', 'project.delete',
  'task.create', 'task.update', 'mission.view', 'mission.complete',
  'document.view', 'document.upload', 'comment.create',
  'finance.view', 'finance.create', 'partner.view', 'partner.invite',
  'report.view', 'report.generate', 'ai.chat', 'notification.view',
  'settings.manage', 'users.manage', 'audit.view',
];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  admin: ALL,
  client: [
    'dashboard.view', 'property.view', 'project.view', 'document.view', 'document.upload',
    'comment.create', 'finance.view', 'report.view', 'report.generate', 'ai.chat', 'notification.view',
  ],
  partner: ['mission.view', 'mission.complete', 'document.upload', 'comment.create', 'notification.view'],
  viewer: ['dashboard.view', 'property.view', 'project.view', 'document.view', 'report.view', 'notification.view'],
};

export function can(user: Pick<AppUser, 'role'> | null | undefined, permission: Permission): boolean {
  if (!user) return false;
  return ROLE_PERMISSIONS[user.role]?.includes(permission) ?? false;
}

export function canAny(user: Pick<AppUser, 'role'> | null | undefined, permissions: Permission[]): boolean {
  return permissions.some((p) => can(user, p));
}

/** Partner data-scope rule: partners are restricted to their assigned missions/projects. */
export function isPartnerScoped(role: Role): boolean {
  return role === 'partner';
}
