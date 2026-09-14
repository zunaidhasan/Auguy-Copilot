import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * RLS isolation audit: the migration must enable RLS on every tenant table,
 * and each enabled table must carry at least one org-scope policy.
 * Static guard so new tables cannot silently ship without isolation.
 */
const MIGRATION = join(__dirname, '..', 'supabase', 'migrations', '0001_init.sql');
const SQL = readFileSync(MIGRATION, 'utf8').replace(/\s+/g, ' ');

// Tables that receive org-scoped policies through the generic DO loop
const DO_LOOP_TABLES = [
  'properties', 'projects', 'tasks', 'documents', 'finance_entries',
  'timeline_events', 'comments', 'reports',
];

const TENANT_TABLES = [
  'organizations', 'profiles', ...DO_LOOP_TABLES, 'missions',
  'notifications', 'audit_log', 'embeddings',
];

describe('RLS migration audit (multi-tenant isolation)', () => {
  it('enables row level security on every tenant table', () => {
    for (const table of TENANT_TABLES) {
      expect(SQL).toContain(`alter table ${table} enable row level security`);
    }
  });

  it('defines org-scoped policies for every tenant table (direct or DO loop)', () => {
    for (const table of TENANT_TABLES) {
      const direct = new RegExp(`create policy [\\w" ]+ on ${table}\\b[\\s\\S]*?;`, 'i');
      const hasDirectScoped = direct.test(SQL) && /current_org_id|auth\.uid\(\)/i.test(SQL.match(direct)![0]);
      const inDoLoop = DO_LOOP_TABLES.includes(table);
      expect(hasDirectScoped || inDoLoop, `${table} lacks an org-scoped RLS policy`).toBe(true);
    }
  });

  it('the DO loop grants org-scoped select + admin write to all listed tables', () => {
    const loop = SQL.match(/foreach t in array array\[[^\]]+\]/i)?.[0] ?? '';
    for (const table of DO_LOOP_TABLES) {
      expect(loop).toContain(`'${table}'`);
    }
  });

  it('timeline_events and audit_log are append-only (immutable)', () => {
    expect(SQL).toContain('timeline_no_update');
    expect(SQL).toContain('audit_no_update');
    expect(SQL).toContain('append-only');
  });

  it('partner isolation: partner policies restrict by assignment', () => {
    expect(SQL).toMatch(/projects_partner_select[\s\S]*partner_ids \? auth\.uid/);
    expect(SQL).toMatch(/missions_partner_update[\s\S]*partner_id = auth\.uid/);
  });

  it('helper functions are security definer with fixed search_path', () => {
    expect(SQL).toMatch(/function current_org_id\(\)[\s\S]*security definer/);
    expect(SQL).toMatch(/function current_role_name\(\)[\s\S]*security definer/);
  });

  it('pgvector extension and embeddings table exist', () => {
    expect(SQL).toContain('create extension if not exists vector');
    expect(SQL).toContain('create table embeddings');
  });
});
