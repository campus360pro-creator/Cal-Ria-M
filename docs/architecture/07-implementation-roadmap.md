# Implementation roadmap and tracker

> **Revalidated 18 Dec 2026.** This document is part of the baseline. Items changed by the revalidation are marked inline with their register id; see the [corrections register](12-corrections-register.md) and [database audit](09-database-audit.md). Where this page and the audit disagree, the audit wins.

Statuses: Not Started · Under Inspection · Analysed · Designed · Approved · In Progress · Implemented · Tested ·
Verified · Blocked. Progress is measured by verified behaviour, not files written.

## Phase plan

| Phase | Output | Exit criteria |
| --- | --- | --- |
| 0 Audit | [repository audit](../audit/00-repository-audit.md), [UI inventory](../audit/01-ui-inventory.md), screenshots, crawl data | Every route × business type rendered and crawled; gaps listed |
| 1 Domain | [domain model](01-domain-model.md) | Conflicts resolved, decisions listed |
| 2 Database | [design](02-database-design.md), [dictionary](03-data-dictionary.md), ERDs | **Approval** |
| 3 Backend design | [architecture](04-backend-architecture.md), [API inventory](05-api-inventory.md), [AI boundary](06-ai-service-boundary.md) | **Approval** |
| 4 Review | [README decisions](README.md#decisions-that-need-your-approval) | Decisions D1–D12 answered |
| 5 Foundation + schema | monorepo, docker compose, migration sets 1–5 applied, RLS, seeds, test DB | Migrations up/down on a clean DB; RLS negative tests green; seed reproduces the six demo units |
| 6 Backend foundation | identity, access, org, configuration, files, audit, outbox, idempotency, queues, OpenAPI | Cross-tenant suite green before any customer module |
| 7 Modules | crm → qualification → scheduling → calling → communications → catalog → quotations → commerce → operations → real-estate → marketing/integrations → automation → intelligence → knowledge → assistant → analytics → billing | Per module: migrations, contracts, service + integration tests, OpenAPI, audit, jobs |
| 8 Frontend integration | screen by screen, replace mock services with API hooks | Each interaction in the UI inventory passes against the API (Playwright) |
| 9 Readiness review | scorecard below | ≥ 70–80 % of planned non-AI scope verified |
| 10 AI service | Python FastAPI per [boundary](06-ai-service-boundary.md) | Separate plan |

Recommended order inside Phase 7 follows the dependency map; quotations before real estate because cost sheets
and reservations reuse quotation acceptance.

## Phase 5 task breakdown (first implementation step after approval)

| # | Task | Module | Status | Evidence | Tests | Blockers |
| --- | --- | --- | --- | --- | --- | --- |
| 5.1 | ~~Monorepo restructure of Cal-Ria-M~~ — withdrawn (D9). Replaced by D14: backend = `cal-ria-m-backend`, AI = `cal-ria-m-ai` | repo | Verified | revalidation report §4.1 | backend 25/25, AI 3/3 | — |
| 5.2 | `infra/docker-compose.yml`: postgres 18, pgbouncer, redis, minio, mailpit, clamav | infra | Not Started | | `docker compose up` healthy | Docker on dev machines |
| 5.3 | `packages/db`: drizzle config, schemas `platform`, `app`, `audit`, roles and grants | db | Not Started | | | D6 |
| 5.4 | Migration set 1 (foundation) + RLS helper functions and policies | db | Not Started | | RLS negative tests | |
| 5.5 | Migration sets 2–5 | db | Not Started | | constraints tests per table | |
| 5.6 | Seeds: catalogue from `src/crm.ts`, `industry.ts`, `quote-templates.ts`; permissions; plans; demo tenant | db | Not Started | | seed idempotent | |
| 5.7 | Test database harness (Testcontainers) and factories | db | Not Started | | | |
| 5.8 | Migration/rollback runbook | docs | Not Started | | | |

## Phase 9 readiness scorecard (gate for AI work)

| Area | Weight | Measure |
| --- | --- | --- |
| Schema coverage | 10 | Tables in this design migrated and constraint-tested |
| API implementation | 20 | Endpoints in the API inventory implemented with contract tests |
| Business rules | 15 | Quotation, booking/payment, stage, consent, assignment rules covered by tests |
| Multi-tenant security | 15 | Negative suite, RLS on 100 % of `app` tables, pen-test checklist |
| Permissions | 10 | Every endpoint mapped to a permission; matrix enforced |
| UI integration | 20 | Interactions in the UI inventory verified against the API |
| Operations | 10 | Queues, retries, outbox, backups, monitoring, runbooks |

Score ≥ 70 with no red item in security → AI phase may start.

## Known risks

| Risk | Mitigation |
| --- | --- |
| Restructuring a shared repository while others work on the UI | Agree a freeze window; one `git mv` commit; CI verifies web build and tests |
| UI relies on synchronous local state (instant updates everywhere) | Optimistic TanStack mutations for stage moves, notes, tasks; server is the authority |
| Pricing drift between browser preview and server totals | `packages/domain` shared code + parity tests against today's `calculate()` fixtures |
| Hash routing and deep links in emails | Server-generated links keep hash routes until real routes are introduced |
| Consent and DPDP obligations for calls/WhatsApp | Consent table and gates from day one; retention job; data export/erasure endpoints |
| Real provider integrations (WhatsApp BSP, telephony, Meta/Google) need accounts and approvals | Adapters behind interfaces; simulated providers in non-production; integration work scheduled after credentials exist |
| Scope size (≈121 tables, ≈274 endpoints) | Module-by-module delivery with the scorecard; defer custom objects records, research scheduling, calendar sync |
