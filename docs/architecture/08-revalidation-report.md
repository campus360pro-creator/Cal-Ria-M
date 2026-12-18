# Revalidation report · final system audit before backend development

Date: 18 Dec 2026. Scope: the whole `AI-CRM/` workspace. Method: files opened and read, builds and tests re-run, the
Cal-Ria-M UI crawled in a browser for all six business types, existing journeys re-run. Detailed deliverables:
[database audit](09-database-audit.md) · [UI-to-database matrix](10-ui-database-coverage.md) ·
[backend audit](11-backend-audit.md) · [corrections register and decision log](12-corrections-register.md).

## 1. Workspace inventory (deliverable A)

| Path | What it is | Git | Backend? | Evidence |
| --- | --- | --- | --- | --- |
| `Cal-Ria-M/` | The redesigned CRM UI (Next 15, React 19). Hash-routed SPA + `/quote/[token]`, `/visit/[token]`. Browser-only data (Zustand + localStorage) | `jaikaran7/Cal-Ria-M`, 15 commits, `main` = `b64ada5` | **A — none** | No server code, DB, ORM, migrations or API calls; [repository audit](../audit/00-repository-audit.md) |
| `Cal-Ria-M/docs/{audit,architecture}/` | This program's Phase 0–4 and revalidation documents | untracked (not committed) | — | — |
| `Cal-Ria-M/REBUILD-PLAN.md`, `UI-AUDIT.md` | Teardown of a third-party template ("Lintel"), created 18 Dec 01:05 | git-ignored | — | Not a requirement source (C-30) |
| `voice-ai/` | AI telecalling + work-automation platform, pnpm/Turborepo monorepo | initialised, **no commits, no remote** | **B — foundation implemented** | `apps/api` (NestJS 12 + Fastify), `apps/worker` (BullMQ), `packages/db` (Drizzle schema: orgs, users, roles, teams, memberships, audit_log; migrations `0000_init`, `0001_rls`), `packages/domain` (identity: login, logout, logout-all, switch-org, me; audit; health; tenant DB wrapper), `packages/contracts` (route registry, OpenAPI, voice-internal event schemas → Pydantic), `services/voice` (FastAPI `/health`), `tests/tenancy` (RLS), `tests/e2e` (auth), CI workflow. Rebuilt and tested 18 Dec: build ✓ typecheck ✓ **28/28 tests ✓** |
| `voice-ai/docs/` | Phase 1 plan for voice-ai (architecture, database design, API contracts, folder architecture, Cal-Ria-M integration plan, decisions, tracker) | — | — | Read in full |
| `crm/` | "vaani-crm": a different product (Vite + React 18 UI, **Express + SQLite** backend: orgs with one industry, users, leads, pipelines, custom fields (EAV), calls, campaigns, threads, quotes, education and real-estate tables, 7 test files) | `viswamdatla/crm`, 9 commits | **C — for its own product** | `crm/server/src/{db,migrate,app,industry/*}.js`. Not Cal-Ria-M's backend; used as a design reference only |
| `docs/` (root) | 13–14 Dec architecture plans (HTML + MD) and a decision summary; 14 of 15 MD files identical to `voice-ai/docs` | not a repo | — | `cmp` (C-29) |
| `reports/`, `research_notes/` | Competitor teardown (Outpero) research | — | — | Listed, not requirements |
| `.claude/launch.json` | Browser preview configuration created during this program | — | — | — |

Secrets: `voice-ai/.env` exists (git-ignored); only variable **names** were read. `crm/server/data/.jwt-secret` and
`vaani.db` were not opened.

**Not inspected / limits:** voice-ai's web e2e suite and Docker Compose were not run (no Docker on this machine);
`crm` tests were not run (other product); no real provider (Sarvam, carrier, WhatsApp, payments) exists anywhere to
inspect; Cal-Ria-M public portal pages are exercised only through Playwright journeys (they need a delivered quote in
the same browser).

## 2. UI and business-flow revalidation (deliverable B)

| Check | Result |
| --- | --- |
| Screen inventory vs implementation | Re-verified from source: 52 route ids, 1 auth dialog, 2 public pages; every screen in `src/shell.tsx` routing has an inventory entry. No screen was found that the inventory missed |
| Browser crawl | 267 route × business-type pages rendered (0 failed), 10 658 controls found, 4 590 distinct controls clicked once each: 1 851 redirects, 746 view changes, 644 dialogs/drawers, 62 menus, 79 downloads, 1 100 no visible change (filters, sort, current tab), 108 not clickable (all locator limits, spot-checked by hand). **6 page errors = one real defect: Automation studio → Add step crashes the workspace (C-31).** [Coverage](../audit/02-coverage.md) |
| Nested flows | Existing Playwright journeys re-run against the production build: 54 passed, 1 failed (Call desk colour contrast, C-27) |
| Business types | All six seeded types crawled; type-specific screens (real estate) and labels verified; route matrix in `../audit/evidence/coverage.json` shows which routes each type does not offer (they fall back to Overview) |
| Similar screens with different models | Confirmed different: Agent studio (assistant agents) vs Voice studio (voice agents) (C-14); Bookings (generic) vs Reservations (property) — same table, different `kind` and rules; Calls in Cal-Ria-M vs voice-ai Calls — same entity, Cal-Ria-M needs `lead_id` (C-18); three integration screens — same table |
| Missing operations | Password reset and invitations exist in the UI but not in voice-ai's API (added to the API plan); no screen for phone numbers, branches, agency (kept as provisions) |
| Unverified interactions | Real calls, real messages, payments, AI outputs (simulated in the UI); role variants other than Owner were checked from source and one Viewer journey, not crawled |
| UI-to-database matrix | 134 rows: 110 mapped, 17 derived, 3 client-only, 4 waiting on clarifications; 0 UI values without a persistence strategy ([matrix](10-ui-database-coverage.md)) |

## 3. Findings summary

30 register entries: 2 critical, 10 high, 7 medium, 11 low (23 corrected, 7 open) ([register](12-corrections-register.md)).

The two critical findings changed the plan's foundation:

1. **A tested backend foundation already exists in the workspace** (voice-ai). The Phase 0–3 plan was written as if
   none existed and proposed a parallel stack.
2. **The CRM plan duplicated voice-ai's telecalling domain** with a thinner model.

## 4. Backend workspace decision

**Scenario:** B (a genuine backend foundation exists — voice-ai) for the platform, A (none) for Cal-Ria-M itself.

**Decision (D14) approved by you on 18 Dec and implemented the same day — see §4.1.** Before approval: no new backend workspace was created. Creating one would duplicate voice-ai's identity, tenancy,
contracts, worker and test harness, and its designed telecalling, workflow and knowledge domains. Two options remain
and they need your choice (D14 / Q1):

| | **R1 — one platform backend (recommended)** | R2 — two backends |
| --- | --- | --- |
| Shape | Extend voice-ai into the single backend for Cal-Ria-M: add CRM domain modules to `packages/domain`, extend schema and RLS (business units), keep `services/voice` as the Python AI service. Cal-Ria-M stays the frontend repository and talks to `/v1` through a Next rewrite. Optionally rename the folder (Q2) | voice-ai stays a standalone telecalling product (its documented plan); a separate CRM backend is created and integrates by token exchange, contact sync and webhooks (`voice-ai/docs/cal-ria-m-integration-plan.md`) |
| Duplication | None | Users, orgs, roles, teams, audit, contacts, workflows, knowledge, usage in two databases |
| Consistency | Call outcome → lead stage, opt-out → consent, campaign from CRM leads are single transactions | Eventual consistency over webhooks; reconciliation jobs |
| Cost now | Low: voice-ai has no commits and only the foundation | A second foundation (≈ what voice-ai already has) |
| When R2 is right | — | If voice-ai must be sold or deployed independently of Cal-Ria-M |
| Preservation | Nothing deleted; voice-ai's code, tests and docs stay; Cal-Ria-M untouched | Same |

Under R1 the backend layout is voice-ai's implemented one (validated in the [backend audit](11-backend-audit.md) §2):

```
voice-ai/  (rename optional)
├── apps/
│   ├── api/            NestJS (Fastify) HTTP + WebSocket entry — exists
│   ├── worker/         BullMQ entry — exists
│   └── web/            voice-ai's own UI (login exists); Cal-Ria-M remains the CRM UI
├── packages/
│   ├── contracts/      zod routes/schemas → OpenAPI, web client, Pydantic — exists; add CRM schemas
│   ├── domain/src/     identity ✓ audit ✓ health ✓ shared ✓
│   │                   + access, platform, org, configuration, crm, compliance, qualification, scheduling,
│   │                     communications, catalog, quotations, commerce, operations, real-estate, marketing,
│   │                     integrations, assistant, analytics, billing   (planned, not created)
│   │                   + voice-ai planned: contacts→crm, agents, library, voice-profiles, telephony, campaigns,
│   │                     calls, analysis, workflows, knowledge, usage, webhooks
│   ├── db/             Drizzle schema, migrations, RLS, seed — exists
│   └── config/         shared TS/ESLint — exists
├── services/voice/     Python FastAPI (media/AI later) — exists
├── tests/{tenancy,e2e} exists
└── infra/              compose + bootstrap SQL — exists
```

Per the revalidation rules, no module folders, migrations or business code were added.

### 4.1 Implemented on 18 Dec (after your approval)

| Step | Result |
| --- | --- |
| Backup | `voice-ai` source archived before any change (355 files, scratch backup outside the workspace) |
| Python service → own repository | `voice-ai/services/voice` moved to **`AI-CRM/cal-ria-m-ai/`** (new git repo, no commits). Config reads its own `.env`; `.env.example`, `.gitignore`, README added; contract schema vendored at `contracts/voice-internal.schema.json`; `scripts/gen-models.sh` regenerates Pydantic models. Verified: `uv sync`, **pytest 3/3**, ruff clean, regenerated models identical |
| Backend | `voice-ai` renamed **`AI-CRM/cal-ria-m-backend/`**; package scope `@voice-ai/*` → `@cal-ria-m/*` (51 files); Python removed from the pnpm workspace, `gen` script, `dev` filter and CI; README rewritten for the single-backend role. Verified on a clean reinstall: build ✓ typecheck ✓ lint ✓ contracts regenerated (OpenAPI and JSON Schema byte-identical) ✓ **tests 25/25** (API 13, tenancy 6, contracts 3, domain 2, worker 1) against the local test database |
| Not changed | `Cal-Ria-M` source; `crm/` (other product); database/role/cookie names (C-33); the edited `.env` (C-32) |

Final layout:

```
AI-CRM/
├── Cal-Ria-M/           frontend (Next.js) — unchanged; plan in docs/architecture
├── cal-ria-m-backend/   the single Node backend (NestJS + Fastify, Drizzle/PostgreSQL + RLS, Redis/BullMQ)
│   ├── apps/{api,worker,web}   packages/{contracts,domain,db,config}   tests/{tenancy,e2e}   infra/
└── cal-ria-m-ai/        Python AI service (FastAPI) — no DB access, talks to the backend's /internal API
(crm/ — separate POC, untouched; docs/, reports/, research_notes/ — history and research)
```

## 5. Readiness (deliverable G)

| Area | Assessment | Evidence | What blocks "ready" |
| --- | --- | --- | --- |
| 1. UI and business-flow coverage | **Ready** | Source re-read; 267 pages × 4 590 controls crawled; 54/55 journeys; matrix with 0 unmapped values | Two UI defects to fix before Phase 8 sign-off (C-27, C-31) |
| 2. Database design completeness | **Ready (logical)** | 139 tables audited, each tied to a screen, rule or provider need; D14 = R1, so calling tables live in this schema | Q3–Q5 |
| 3. Schema and relationship correctness | **Ready after corrections** | Relationship audit with cardinality, FK, nullability, delete rule; composite tenant FKs; no circular dependencies | Corrections are documented; DDL not yet written (by rule) |
| 4. Multi-tenant readiness | **Partially implemented, design complete** | RLS, non-owner role, policy coverage test, zero-rows-without-context: implemented and passing | Unit-level RLS and composite FKs not yet in code |
| 5. Backend architecture | **Ready** | Stack implemented and tested; module inventory complete; conventions unified; D14 approved | Q3–Q5 affect single tables only |
| 6. Security | **Foundation implemented; gaps listed** | Auth, CSRF, rate limit, audit, fail-closed routes tested | Reset/invitations, unit access, upload pipeline, webhook signing, platform admin, audit FK rule (C-08) |
| 7. AI integration | **Ready (contracts)** | Event schemas implemented with Pydantic generation; media path outside NestJS; no DB access for Python | Document-AI contracts to be added when built |
| 8. Backend workspace | **Ready** | D14 implemented: `cal-ria-m-backend` (25/25 tests) + `cal-ria-m-ai` (3/3 tests) | — |

## 6. Answers

1. **Already correct:** business type on business units (D1); one lead record (D2); data placement rule (D4);
   unifying duplicated UI concepts (D5); Drizzle, zod contracts, built-in auth, modular monolith, BullMQ, outbox,
   share-link hashing, money in paise, consent gates, the AI media/control split and "Python never touches the DB".
2. **Missing:** awareness of the existing voice-ai backend; suppression/DND, outbound webhooks, API keys, encrypted
   integration credentials; invitations and password reset in the backend; unit-level access in code; per-user
   preferences; delete rules; contact–unit relationship; `lead_id`/`business_unit_id` on calling tables.
3. **Corrected:** 23 register items marked *Corrected* — conventions aligned with implemented code, duplicated
   calling/workflow/knowledge tables replaced, contacts model, composite stage FK, delete rules, permission model
   simplified, 14 tables without a UI purpose dropped or deferred, invitations added, naming clashes resolved, Cal-Ria-M
   monorepo move withdrawn. All earlier documents carry inline notes pointing to the register.
4. **Unresolved:** Q3 campaign overrides, Q4 voice-agent direction,
   Q5 two approval amounts, Q6 template teardown files, Q7 the edited backend `.env` (C-32); C-33 internal names; C-31 Add-step crash and C-27 contrast (frontend); C-08 and C-28 are changes to existing voice-ai code to make in
   the first implementation step; C-27 is a UI fix.
5. **Database design ready?** Yes as a logical schema, subject to D14. Not as migrations — those are the first
   implementation task.
6. **Backend architecture ready?** Yes, subject to D14.
7. **Separate backend workspace needed and created?** No new one was needed: the existing voice-ai foundation became
   the single backend (`cal-ria-m-backend`) and its Python part became its own repository (`cal-ria-m-ai`), as approved.
8. **Next phase:** answer Q3–Q5 and Q7, then start implementation in this order: (a) make the first commit of `cal-ria-m-backend` and `cal-ria-m-ai` (and create their remotes);
   (b) identity/access extensions — CRM modules and `manage` level, invitations, reset, business units, unit access,
   composite FKs, unit-level RLS, audit FK rule — with tenancy tests; (c) configuration + industry catalogue seed;
   (d) CRM core (contacts/leads/activities) and the first Cal-Ria-M screens on the API (Leads, lead page).
