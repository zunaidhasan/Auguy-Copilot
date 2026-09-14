import { describe, expect, it } from 'vitest';
import { ROLE_PERMISSIONS, can, isPartnerScoped, type Permission } from '@/lib/rbac';
import type { AppUser } from '@/types';

const user = (role: AppUser['role']): AppUser => ({
  id: 'u1', email: 'u@test.be', fullName: 'U', role, organizationId: 'org',
});

describe('RBAC permission matrix', () => {
  it('admin has every permission', () => {
    const all: Permission[] = [
      'dashboard.view', 'property.view', 'property.create', 'property.update', 'property.delete',
      'project.view', 'project.create', 'project.update', 'project.delete',
      'task.create', 'task.update', 'mission.view', 'mission.complete',
      'document.view', 'document.upload', 'comment.create', 'finance.view', 'finance.create',
      'partner.view', 'partner.invite', 'report.view', 'report.generate',
      'ai.chat', 'notification.view', 'settings.manage', 'users.manage', 'audit.view',
    ];
    for (const p of all) expect(can(user('admin'), p)).toBe(true);
  });

  it('client can view and comment but never modify critical data', () => {
    expect(can(user('client'), 'property.view')).toBe(true);
    expect(can(user('client'), 'comment.create')).toBe(true);
    expect(can(user('client'), 'report.view')).toBe(true);
    expect(can(user('client'), 'property.create')).toBe(false);
    expect(can(user('client'), 'property.delete')).toBe(false);
    expect(can(user('client'), 'users.manage')).toBe(false);
    expect(can(user('client'), 'audit.view')).toBe(false);
  });

  it('partner is limited to missions and uploads', () => {
    expect(can(user('partner'), 'mission.view')).toBe(true);
    expect(can(user('partner'), 'mission.complete')).toBe(true);
    expect(can(user('partner'), 'document.upload')).toBe(true);
    expect(can(user('partner'), 'property.view')).toBe(false);
    expect(can(user('partner'), 'finance.view')).toBe(false);
    expect(can(user('partner'), 'project.create')).toBe(false);
  });

  it('viewer is read-only', () => {
    expect(can(user('viewer'), 'dashboard.view')).toBe(true);
    expect(can(user('viewer'), 'property.view')).toBe(true);
    expect(can(user('viewer'), 'document.upload')).toBe(false);
    expect(can(user('viewer'), 'comment.create')).toBe(false);
    expect(can(user('viewer'), 'project.update')).toBe(false);
  });

  it('every role has a defined permission list and dashboard visibility rules hold', () => {
    expect(ROLE_PERMISSIONS.admin.length).toBeGreaterThan(0);
    expect(ROLE_PERMISSIONS.client).toContain('ai.chat');
    expect(ROLE_PERMISSIONS.partner).not.toContain('dashboard.view');
    expect(ROLE_PERMISSIONS.viewer).toContain('dashboard.view');
    expect(isPartnerScoped('partner')).toBe(true);
    expect(isPartnerScoped('admin')).toBe(false);
  });

  it('denies everything for missing user', () => {
    expect(can(null, 'dashboard.view')).toBe(false);
    expect(can(undefined, 'property.view')).toBe(false);
  });
});
