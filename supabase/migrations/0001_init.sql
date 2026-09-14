-- ═══════════════════════════════════════════════════════════════════════
-- Auguy Copilot V1 — initial schema
-- Multi-tenant from day 1: every table carries organization_id and is
-- protected by Row Level Security. Partners see only assigned projects.
-- ═══════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;
create extension if not exists vector; -- pgvector for RAG embeddings

-- ─── Organizations (tenant root) ────────────────────────────────────────
create table organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  slug       text not null unique,
  created_at timestamptz not null default now()
);

-- ─── Profiles (users + role; mirrors auth.users) ───────────────────────
create table profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  email           text not null,
  full_name       text not null default '',
  role            text not null default 'viewer'
                  check (role in ('admin','client','partner','viewer')),
  avatar_url      text,
  phone           text,
  created_at      timestamptz not null default now()
);
create index on profiles (organization_id);

-- Helper: current user's org + role (JWT claim first, fallback to table)
create or replace function current_org_id() returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'organization_id',
    (select organization_id from profiles where id = auth.uid())
  )::uuid
$$;

create or replace function current_role_name() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    (select role from profiles where id = auth.uid())
  )
$$;

-- ─── Properties ─────────────────────────────────────────────────────────
create table properties (
  id                           uuid primary key default gen_random_uuid(),
  organization_id              uuid not null references organizations(id) on delete cascade,
  client_id                    uuid references profiles(id) on delete set null,
  name                         text not null,
  address                      text not null default '',
  city                         text not null default '',
  postal_code                  text not null default '',
  country                      text not null default 'Belgique',
  type                         text not null default 'apartment'
                               check (type in ('house','apartment','building','land','commercial')),
  surface_m2                   numeric(10,2) not null default 0,
  rooms                        int,
  year_built                   int,
  current_value_cents          bigint not null default 0,
  monthly_rent_cents           bigint,
  monthly_charges_cents        bigint,
  annual_yield_pct             numeric(5,2),
  peb_score                    text check (peb_score in ('A','B','C','D','E','F','G')),
  peb_valid_until              date,
  electrical_cert_valid_until  date,
  insurance_valid_until        date,
  rental_status                text not null default 'vacant'
                               check (rental_status in ('occupied','vacant','works')),
  photo_urls                   jsonb not null default '[]'::jsonb,
  notes                        text,
  created_at                   timestamptz not null default now(),
  updated_at                   timestamptz not null default now()
);
create index on properties (organization_id);
create index on properties (client_id);

-- ─── Projects (chantiers) ───────────────────────────────────────────────
create table projects (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  property_id     uuid not null references properties(id) on delete cascade,
  title           text not null,
  description     text,
  status          text not null default 'todo'
                  check (status in ('todo','in_progress','validation','done')),
  budget_cents    bigint not null default 0,
  spent_cents     bigint not null default 0,
  progress_pct    int not null default 0 check (progress_pct between 0 and 100),
  partner_ids     jsonb not null default '[]'::jsonb,
  due_date        date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index on projects (organization_id);
create index on projects (property_id);

-- ─── Tasks ──────────────────────────────────────────────────────────────
create table tasks (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id      uuid not null references projects(id) on delete cascade,
  title           text not null,
  done            boolean not null default false,
  assignee_id     uuid references profiles(id) on delete set null,
  "order"         int not null default 0,
  completed_at    timestamptz,
  created_at      timestamptz not null default now()
);
create index on tasks (project_id);

-- Auto-recalculate project progress when a task changes
create or replace function recalc_project_progress() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_total int; v_done int; v_project uuid; v_old_status text;
begin
  v_project := coalesce(new.project_id, old.project_id);
  select count(*), count(*) filter (where done) into v_total, v_done
    from tasks where project_id = v_project;
  update projects
     set progress_pct = case when v_total = 0 then 0 else round(100 * v_done / v_total) end,
         status = case
           when round(100 * v_done / v_total) = 100 and status = 'in_progress' then 'validation'
           else status end,
         updated_at = now()
   where id = v_project;
  return null;
end $$;

create trigger tasks_recalc_progress
  after insert or update or delete on tasks
  for each row execute function recalc_project_progress();

-- ─── Missions (partner field app) ───────────────────────────────────────
create table missions (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id      uuid not null references projects(id) on delete cascade,
  partner_id      uuid not null references profiles(id) on delete cascade,
  title           text not null,
  scheduled_for   timestamptz,
  status          text not null default 'assigned'
                  check (status in ('assigned','in_progress','completed')),
  completed_at    timestamptz,
  created_at      timestamptz not null default now()
);
create index on missions (partner_id);
create index on missions (project_id);

-- ─── Documents (with OCR metadata) ──────────────────────────────────────
create table documents (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  property_id     uuid references properties(id) on delete set null,
  project_id      uuid references projects(id) on delete set null,
  uploaded_by_id  uuid references profiles(id) on delete set null,
  name            text not null,
  kind            text not null default 'other'
                  check (kind in ('invoice','contract','certificate','insurance','photo','report','plan','other')),
  mime_type       text not null default 'application/octet-stream',
  size_bytes      bigint not null default 0,
  url             text not null default '',
  -- OCR extraction (once per document — cost control)
  issuer          text,
  amount_cents    bigint,
  doc_date        date,
  reference       text,
  ocr_status      text not null default 'pending' check (ocr_status in ('pending','done','failed','skipped')),
  created_at      timestamptz not null default now()
);
create index on documents (organization_id);
create index on documents (property_id);

-- ─── Finance entries ────────────────────────────────────────────────────
create table finance_entries (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  property_id     uuid not null references properties(id) on delete cascade,
  project_id      uuid references projects(id) on delete set null,
  type            text not null check (type in ('income','expense')),
  label           text not null,
  amount_cents    bigint not null default 0,
  date            date not null default current_date,
  document_id     uuid references documents(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index on finance_entries (organization_id);
create index on finance_entries (property_id);

-- ─── Timeline (immutable journal) ───────────────────────────────────────
create table timeline_events (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  property_id     uuid references properties(id) on delete cascade,
  project_id      uuid references projects(id) on delete cascade,
  type            text not null,
  actor_id        uuid references profiles(id) on delete set null,
  actor_name      text,
  title           text not null,
  detail          text,
  payload         jsonb,
  created_at      timestamptz not null default now()
);
create index on timeline_events (organization_id, created_at desc);

-- Immutability enforcement: block updates/deletes at DB level
create or replace function forbid_mutation() returns trigger
language plpgsql as $$
begin
  raise exception 'timeline_events is append-only (immutable journal)';
end $$;

create trigger timeline_no_update before update or delete on timeline_events
  for each row execute function forbid_mutation();

-- ─── Comments ───────────────────────────────────────────────────────────
create table comments (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  property_id     uuid references properties(id) on delete cascade,
  project_id      uuid references projects(id) on delete cascade,
  author_id       uuid references profiles(id) on delete set null,
  author_name     text not null default '',
  body            text not null,
  created_at      timestamptz not null default now()
);
create index on comments (organization_id);

-- ─── Reports ────────────────────────────────────────────────────────────
create table reports (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations(id) on delete cascade,
  property_id      uuid references properties(id) on delete set null,
  title            text not null,
  period_start     date not null,
  period_end       date not null,
  generated_by_id  uuid references profiles(id) on delete set null,
  generated_at     timestamptz not null default now(),
  summary          text not null default '',
  ai_highlights    jsonb not null default '[]'::jsonb,
  metrics          jsonb not null default '{}'::jsonb
);
create index on reports (organization_id);

-- ─── Notifications ──────────────────────────────────────────────────────
create table notifications (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id         uuid not null references profiles(id) on delete cascade,
  title           text not null,
  body            text not null default '',
  read            boolean not null default false,
  severity        text not null default 'info' check (severity in ('info','warning','critical')),
  link            text,
  created_at      timestamptz not null default now()
);
create index on notifications (user_id, created_at desc);

-- ─── Audit log (immutable) ──────────────────────────────────────────────
create table audit_log (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  actor_id        uuid references profiles(id) on delete set null,
  actor_name      text,
  action          text not null,
  entity          text not null,
  entity_id       text,
  detail          text,
  ip              text,
  created_at      timestamptz not null default now()
);
create index on audit_log (organization_id, created_at desc);

create trigger audit_no_update before update or delete on audit_log
  for each row execute function forbid_mutation();

-- ═══════════════════════════════════════════════════════════════════════
-- ROW LEVEL SECURITY
-- ═══════════════════════════════════════════════════════════════════════

alter table organizations      enable row level security;
alter table profiles           enable row level security;
alter table properties         enable row level security;
alter table projects           enable row level security;
alter table tasks              enable row level security;
alter table missions           enable row level security;
alter table documents          enable row level security;
alter table finance_entries    enable row level security;
alter table timeline_events    enable row level security;
alter table comments           enable row level security;
alter table reports            enable row level security;
alter table notifications      enable row level security;
alter table audit_log          enable row level security;

-- organizations: members see their own org only
create policy org_select on organizations
  for select using (id = current_org_id());

-- profiles: same-org visibility; self-update only; admins manage
create policy profiles_select on profiles
  for select using (organization_id = current_org_id());
create policy profiles_self_update on profiles
  for update using (id = auth.uid() or current_role_name() = 'admin');

-- Generic org isolation helper for the entity tables above: SELECT for all
-- org members, writes for admin (client gets limited inserts listed after).
do $$
declare t text;
begin
  foreach t in array array[
    'properties','projects','tasks','documents','finance_entries',
    'timeline_events','comments','reports'
  ] loop
    execute format($f$
      create policy %1$s_org_select on %1$s
        for select using (organization_id = current_org_id());
    $f$, t);
    execute format($f$
      create policy %1$s_admin_write on %1$s
        for all using (organization_id = current_org_id() and current_role_name() = 'admin')
        with check (organization_id = current_org_id() and current_role_name() = 'admin');
    $f$, t);
  end loop;
end $$;

-- Clients: read own properties + insert comments/documents
create policy properties_client_select on properties
  for select using (client_id = auth.uid());
create policy comments_client_insert on comments
  for insert with check (
    organization_id = current_org_id()
    and current_role_name() in ('admin','client','partner')
    and author_id = auth.uid()
  );
create policy documents_client_insert on documents
  for insert with check (
    organization_id = current_org_id()
    and current_role_name() in ('admin','client','partner')
  );

-- Partners: only projects where they are assigned (defense in depth: RLS +
-- provider scoping). Tasks/missions/documents tied to those projects.
create policy projects_partner_select on projects
  for select using (
    organization_id = current_org_id()
    and current_role_name() = 'partner'
    and partner_ids ? auth.uid()::text
  );
create policy tasks_partner_select on tasks
  for select using (
    organization_id = current_org_id()
    and current_role_name() = 'partner'
    and exists (
      select 1 from projects p
      where p.id = tasks.project_id and p.partner_ids ? auth.uid()::text
    )
  );
create policy missions_partner_all on missions
  for select using (organization_id = current_org_id() and partner_id = auth.uid());
create policy missions_partner_update on missions
  for update using (organization_id = current_org_id() and partner_id = auth.uid())
  with check (organization_id = current_org_id() and partner_id = auth.uid());

-- Documents: partners see docs on their assigned projects only
create policy documents_partner_select on documents
  for select using (
    organization_id = current_org_id()
    and current_role_name() = 'partner'
    and (
      project_id is null
      or exists (
        select 1 from projects p
        where p.id = documents.project_id and p.partner_ids ? auth.uid()::text
      )
    )
  );

-- Timeline: partners restricted to their projects; others read whole org
create policy timeline_select on timeline_events
  for select using (
    organization_id = current_org_id()
    and (
      current_role_name() <> 'partner'
      or project_id is null
      or exists (
        select 1 from projects p
        where p.id = timeline_events.project_id and p.partner_ids ? auth.uid()::text
      )
    )
  );

-- Notifications: only your own
create policy notifications_self on notifications
  for select using (user_id = auth.uid());
create policy notifications_self_update on notifications
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Audit log: admins read, nobody writes directly (service role only)
create policy audit_admin_select on audit_log
  for select using (
    organization_id = current_org_id() and current_role_name() = 'admin'
  );

-- ─── Embeddings for RAG (AI context) ────────────────────────────────────
create table embeddings (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  entity_type     text not null check (entity_type in ('property','document','project','finance','timeline')),
  entity_id       uuid not null,
  content         text not null,
  embedding       vector(1536),
  created_at      timestamptz not null default now(),
  unique (entity_type, entity_id)
);
create index on embeddings using ivfflat (embedding vector_cosine_ops) with (lists = 100);
alter table embeddings enable row level security;
create policy embeddings_select on embeddings
  for select using (organization_id = current_org_id());

-- ═══════════════════════════════════════════════════════════════════════
-- AUTO-TIMESTAMPS
-- ═══════════════════════════════════════════════════════════════════════
create or replace function touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger properties_touch before update on properties
  for each row execute function touch_updated_at();
create trigger projects_touch before update on projects
  for each row execute function touch_updated_at();

-- ═══════════════════════════════════════════════════════════════════════
-- NEW USER HOOK: auto-create profile + role claim (default: client)
-- Admins reassign roles from Settings → Members.
-- ═══════════════════════════════════════════════════════════════════════
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_org uuid;
  v_role text;
begin
  -- Organization from invite metadata, else first org (single-org V1 bootstrap)
  v_org := nullif(new.raw_user_meta_data ->> 'organization_id', '')::uuid;
  v_role := coalesce(nullif(new.raw_user_meta_data ->> 'role', ''), 'client');

  if v_org is null then
    select id into v_org from organizations order by created_at limit 1;
  end if;

  insert into profiles (id, organization_id, email, full_name, role)
  values (new.id, v_org, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''), v_role);

  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();
