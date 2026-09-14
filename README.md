<!-- Replace YOUR_USERNAME with your GitHub username after creating the repo -->
<div align="center">

# 🏠 Auguy Copilot

**The AI-powered real-estate coordination OS** — for property owners and investors,
especially diaspora / remote owners.

Not a CRM. Not a listing platform. The copilot that **centralizes**, **coordinates**
and **anticipates** everything around a property portfolio.

[![CI](https://github.com/YOUR_USERNAME/auguy-copilot/actions/workflows/ci.yml/badge.svg)](https://github.com/YOUR_USERNAME/auguy-copilot/actions/workflows/ci.yml)
![Scope](https://img.shields.io/badge/scope-V1%20MVP-F59E0B)
![Tests](https://img.shields.io/badge/tests-38%20passing-brightgreen)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%C2%B7%20Auth%20%C2%B7%20RLS-3FCF8E?logo=supabase&logoColor=white)
![OpenAI](https://img.shields.io/badge/OpenAI-RAG%20%C2%B7%20OCR-412991?logo=openai&logoColor=white)
![i18n](https://img.shields.io/badge/i18n-FR%20%C2%B7%20EN%20%C2%B7%20NL-blue)

</div>

> **Build Less.** Every feature below passes the 5-question filter. Only Must-Have V1 scope is implemented — explicitly *no* marketplace, public API, WhatsApp, e-signature, billing or video comparison.

---

## The three pillars

| Pillar | How V1 delivers it |
|---|---|
| **Centralize** | One source of truth: properties, documents (OCR), works, finance, immutable timeline |
| **Coordinate** | 4 roles (Admin / Client / Partner / Viewer) in one environment, strict RBAC + org isolation |
| **Anticipate** | Grounded AI (Ask My Portfolio + weekly brief + anomaly detection), Property Health Score |

## Tech stack (as mandated)

- **Frontend:** React 18 + TypeScript + Vite + Tailwind CSS (shadcn-style primitives, Lucide icons)
- **Backend:** Supabase — PostgreSQL, **RLS multi-tenant**, Edge Functions, Realtime, Storage
- **Auth:** Supabase Auth (email + Google OAuth), JWT claims (`role`, `organization_id`)
- **AI:** OpenAI via Edge Functions — RAG with pgvector, OCR on upload, weekly briefs
- **Storage:** Supabase Storage (+ Cloudinary hook point for media optimization)
- **Email:** Resend (weekly brief + critical notifications)
- **Hosting:** Supabase EU + Vercel EU (`fra1`), GitHub CI/CD (dev/staging/main)

## Quick start (zero config demo)

```bash
npm install
npm run dev
```

The app boots in **demo mode** with a realistic Belgian portfolio (5 properties, 5 chantiers, invoices with a seeded anomaly, missions, notifications). No env vars needed.

Demo identities (password `demo`):

| Email | Role | Experience |
|---|---|---|
| `admin@auguy.be` | Admin | Full portal: dashboard, kanban, docs, reports, AI, partners, audit |
| `client@auguy.be` | Owner | Own properties only, read + comments + reports |
| `partner@auguy.be` | Partner | Redirected to the **field app** (`/app`): mission → photo → voice → done |
| `viewer@auguy.be` | Viewer | Read-only |

## Production setup

```bash
cp .env.example .env   # fill VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY
supabase link --project-ref <ref>
supabase db push                  # applies supabase/migrations/*.sql
supabase functions deploy         # ai-chat, process-ocr, mission-complete, weekly-brief, unified-search, generate-report
```

Set Edge Function secrets: `OPENAI_API_KEY`, `RESEND_API_KEY`, `REPORT_FROM_EMAIL`, `APP_URL`.
Schedule the weekly brief (Supabase cron → `POST /functions/v1/weekly-brief`).

### Data model (multi-tenant core)

`organizations → profiles (role) → properties → projects → tasks / missions / documents / finance_entries / comments / timeline_events / reports / notifications / audit_log / embeddings`

Every table carries `organization_id`; RLS policies enforce isolation at the DB level **and** both DataProviders scope every query again at the API layer (defense in depth). Partners see only projects where `partner_ids ? auth.uid()`. `timeline_events` and `audit_log` are **append-only at the DB level** (mutation triggers raise).

## Architecture

```
src/
  api/        DataProvider contract + Demo & Supabase implementations
  auth/       AuthProvider contract + Demo & Supabase implementations
  components/ UI primitives (shadcn-style) + HealthRing, KpiCard, TimelineFeed
  data/       Bundled demo dataset (realistic, seeded anomaly)
  i18n/       FR / EN / NL dictionaries + provider
  lib/        rbac, health-score, ai-engine (RAG/search/brief), ai-guard,
              analytics (anomalies/deadlines), report builder, offline queue
  pages/      Dashboard, Properties, PropertyDetail, Projects (Kanban),
              Documents, Timeline, Reports, AiCopilot, Search, Partners,
              Notifications, Settings, partner/Missions (field app)
supabase/
  migrations/ 0001 schema+RLS · 0002 storage · 0003 search/vector RPCs
  functions/  ai-chat · process-ocr · mission-complete · weekly-brief ·
              unified-search · generate-report
```

### AI non-invention (hard rule)

- Retrieval is built **only** from system records (pgvector over `embeddings`, org-scoped).
- The Edge Function prompt includes the refusal sentence; ungrounded drafts are **downgraded to refusal** server-side and again in the client (`ai-guard`).
- Every grounded answer carries **citations**; the UI links each citation to its record.
- Same guard is unit-tested (`tests/ai-non-invention.test.ts`).

### Property Health Score

0–100 weighted score from 8 criteria (PEB 12, insurance 12, yield 12, electrical 10, occupancy 10, charges 8, core data 8, data completeness 6). Pure function — identical on property cards, dashboard, reports and AI context.

## Performance & UX targets

| Target | Implementation |
|---|---|
| Dashboard < 2 s | Parallel queries, KPI skeletons, no waterfall |
| Search < 1 s | Postgres trigram/FTS RPC + client-side instant fallback in demo |
| AI < 5 s | 4o-mini, cached embeddings, retrieval-first |
| Upload < 10 s | Client-side canvas compression before upload; OCR is async |
| Partner flow < 30 s | 3 taps: capture → speak → done; offline queue |
| Lighthouse ≥ 95 | Code-split vendor chunks, dark-mode first, WCAG AA focus rings |

## Testing

```bash
npm test
```

- **Health score** unit tests (compliance, expiry, determinism)
- **RBAC** matrix tests (all 4 roles, denial defaults)
- **AI non-invention** (refusal on no-data, citation enforcement, anomaly detection)
- **RLS migration audit** — static guard: every tenant table must have RLS + org policy; append-only journal; partner isolation (`tests/rls-migration.test.ts`)
- **Demo provider integration** — role scoping, mission completion flow, progress auto-recalc, audit minimization
- **i18n parity** — FR/EN/NL key-by-key

## CI/CD

- `ci.yml`: typecheck + tests + build on every PR to `dev`/`staging`/`main`
- Vercel Git integration: automatic deployments on every push (production for `main`, preview for other branches). Requires linking the repo to a Vercel project once — no deploy secrets needed.
- Supabase (migrations + Edge Functions) is deployed manually for now: `supabase db push` / `supabase functions deploy` once the Supabase project is set up.

## Out of V1 (do not add)

WhatsApp integration, e-signature, full video strategy, team management beyond single Admin, shared calendar, Google Drive/Outlook sync, contracts module, marketplace, public API, voice assistant, SMS, multi-org billing, white-label, advanced predictive AI, full offline mode.
