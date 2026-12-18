# Backend architecture audit (revalidation)

Inputs opened: the CRM plan ([architecture](04-backend-architecture.md), [API inventory](05-api-inventory.md),
[AI boundary](06-ai-service-boundary.md)), voice-ai's implementation (`apps/api/src/*`, `apps/worker/src/*`,
`packages/domain/src/**`, `packages/contracts/src/*`, `services/voice/src/voice/*`, tests) and its plan
(`docs/architecture.md`, `api-contracts.md`, `folder-architecture.md`, `decisions.md`). voice-ai was rebuilt and tested
on 18 Dec 2026: build ✓, typecheck ✓, 28/28 tests ✓ (API 13, tenancy 6, contracts 3, domain 2, worker 1, voice 3).

## 1. Technology stack

| Layer | Verdict | Evidence |
| --- | --- | --- |
| Next.js + React + TS + TanStack Query (web) | **Validated.** Cal-Ria-M already uses all four; voice-ai pins the same majors (Next 15.5, React 19.2, TS 5.9) | `CRM/package.json`, `VA/docs/decisions.md` #2–3 |
| NestJS on Fastify, modular monolith | **Validated and implemented** (NestJS 12, ESM). Microservices not justified: one team, one deploy, shared transactions between leads, calls, quotes | `VA/apps/api/src/app.ts` |
| PostgreSQL 17 + pgvector, Drizzle, SQL migrations | **Validated and implemented** (RLS, non-owner app role, `SET LOCAL` per transaction) | `VA/packages/db` |
| Redis + BullMQ | **Validated and implemented** (worker test: job through Redis reaches Postgres) | `VA/apps/worker` |
| Zod contracts → OpenAPI + typed client + generated Pydantic | **Validated and implemented**; this is better than the CRM plan's separate DTOs | `VA/packages/contracts` |
| Python FastAPI voice/AI service | **Validated**; skeleton exists, no provider code (correctly deferred) | `VA/services/voice` |
| Alternatives considered | None recommended. Temporal (workflows) rejected for now as in voice-ai #architecture: BullMQ suffices for minute-to-day runs | |

## 2. Domain boundaries and module inventory

One backend, modules derived from the UI inventory plus voice-ai's telecalling modules. ✓ = exists in code.

| Module | Responsibility | Core entities | Emits | Consumes | Jobs | External | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| identity | sign-in, sessions, switch org, reset, verification, invitations acceptance | users, auth_tokens, invitations | `user.signed_in` | — | email sending | SMTP | ✓ sign-in/out/switch/me; reset, verification, invitations missing |
| access | roles, module levels, data scope, unit access, members, teams, policies, agent profiles | roles, memberships, membership_business_units, teams, org_policies, agent_profiles | `access.changed` | — | cache bust | — | partial ✓ (roles, memberships, teams tables + guard) |
| audit | append-only audit, listing | audit_log | — | all write events | partition maintenance | — | ✓ |
| platform | orgs lifecycle, plans, entitlements, support, platform settings | orgs, plans, features, support_requests | `org.status_changed` | — | — | — | design |
| org | business units, branches, onboarding | business_units, branches | `unit.created` | — | demo reseed | — | design |
| configuration | modules, settings, pipelines, fields, objects, questions, templates catalogue, numbering | business_unit_*, pipelines, field_definitions, … | `config.changed` | — | — | — | design |
| crm | contacts (org-wide) + unit links, accounts, leads, activities, sources, attribution, views, favourites, search, imports/exports, duplicates, verification | contacts, contact_business_units, leads, … | `lead.*`, `contact.*` | `call.completed`, `quote.accepted`, `booking.*`, `visit.*` | imports, exports, duplicate scan | — | design (contacts overlap with voice-ai `contacts` module — one module) |
| compliance | consent, suppression, DND scrub, calling window, disclosure | contact_consents, suppression_entries, dnd_scrubs | `contact.opted_out` | `call.completed` (opt-out outcome) | DND scrub | DND provider | voice-ai design |
| qualification | question sets, answers, queue | qualification_*, lead_qualifications | `qualification.saved` | `call.completed` (extracted answers → proposal) | — | — | design |
| scheduling | tasks, appointments, reminders, recurrence | tasks, task_reminders | `task.*` | many | reminders | calendar (later) | design |
| telecalling: agents, library, voice-profiles, telephony, campaigns, calls, analysis | voice-ai modules unchanged, plus `business_unit_id` and `lead_id` | voice-ai tables | `call.*`, `campaign.*` | `lead.created` (instant rules) | dialler, dispatch, post-call | Sarvam, carrier, LLM | voice-ai design |
| communications | inbox, messages, templates, dispatch | conversations, messages, message_templates | `message.*` | `workflow` actions | dispatch, status sync | WhatsApp BSP, SMTP, SMS | design |
| catalog | catalogue, price items, versions | catalog_items, price_items | — | — | price import | — | design |
| quotations | quotes, versions, state machine, approvals, delivery, portal, templates, exports | quotes, quote_versions, quote_events, quote_responses, share_links, document_templates | `quote.*` | — | PDF/DOCX render | — | design |
| commerce | bookings, schedules, payments, receipts | bookings, payment_schedule_items, payments | `booking.*`, `payment.recorded` | `quote.accepted` | receipts | payment gateway (later) | design |
| operations | handover projects | projects | `project.created` | `quote.accepted` | — | — | design |
| real-estate | projects, units, requirements, matching, shortlists, visits, reservations (via commerce) | property_*, site_visits | `visit.*`, `unit.status_changed` | `booking.*` | visit reminders | maps | design |
| marketing | campaigns and spend | marketing_campaigns | — | `lead.created` (attribution) | provider sync | Meta, Google | design |
| integrations | connections, credentials, inbound webhooks, outbound webhooks, API keys | integration_connections, inbound_events, webhook_*, api_keys | `inbound.received` | all public events (webhooks out) | webhook delivery | many | design (webhooks: voice-ai design) |
| workflows | definitions, versions, engine, response rules | workflows, automation_rules, workflow_runs | `workflow.failed` | domain events | engine steps, delays | — | voice-ai design + CRM rules |
| intelligence | research jobs | research_jobs, research_results | — | — | research run | public web (later) | design |
| knowledge | knowledge bases, sources, chunks, business memory read model | knowledge_* | — | `file.uploaded` | index (AI phase) | embeddings (AI phase) | voice-ai design + access levels |
| assistant | Copilot, owner WhatsApp assistant, assistant agents, action proposals | assistant_* , action_proposals | `proposal.decided` | — | — | LLM (AI phase) | design |
| analytics | read models and materialised views | views, call_daily_stats | — | events | refresh | — | design |
| billing/usage | subscriptions, usage ledger | org_subscriptions, usage_events | — | `call.completed`, `usage` | rollups | — | partial (voice-ai usage design) |
| files, notifications, outbox, idempotency (kernel) | cross-cutting | files, notifications, outbox_events, idempotency_keys | — | — | scan, relay | S3 | design |

**Missing from both earlier plans and now added:** invitations and password reset (UI has them, voice-ai does not);
unit-level access (both plans had org-level only in code); CRM modules in the permission `Module` enum (C-28).
**Removed duplicates:** CRM calling, voice agent, knowledge and workflow modules (use voice-ai's).

Folder placement follows voice-ai's implemented rule: domain modules in `packages/domain/src/<module>`, thin
`apps/api` and `apps/worker`, contracts in `packages/contracts`, schema in `packages/db`. This supersedes the CRM plan's
`apps/api/src/modules` + `kernel/` layout (same separation, different location; voice-ai's lets api and worker share
modules without importing from an app).

## 3. API coverage

| Check | Result |
| --- | --- |
| Conventions | Replaced by implemented ones (C-03): `/v1`, `{items,nextCursor}`, `sort=field:desc`, error body `{error:{code,message,details,requestId}}`, `Idempotency-Key`, `If-Match`. Every route declared in `packages/contracts/src/routes.ts` with module + level; contract-less routes are denied (implemented) |
| UI operations mapped | Every interaction in the [API inventory](05-api-inventory.md) §1 (274 method+path pairs) still maps; 24 calling/voice/workflow/knowledge method+path pairs there (counted) are **superseded** by voice-ai's designed endpoints (`/v1/calls`, `/v1/campaigns`, `/v1/agents`, `/v1/workflows`, `/v1/knowledge-bases`) with `businessUnitId` added as a filter/body field |
| Unit scoping | CRM paths `/v1/business-units/{unitId}/…` kept for unit-owned resources; org-wide resources (`/v1/contacts`, `/v1/calls?unitId=`) carry the unit as a filter. Guard checks unit access for both |
| Missing APIs found | `POST /v1/auth/password-reset`, `POST /v1/auth/password-reset/confirm`, `POST /v1/invitations`, `POST /v1/invitations/{token}/accept`, `DELETE /v1/invitations/{id}`; `GET /v1/me/preferences`; `POST /v1/contacts/{id}/business-units` (link) |
| Duplicates removed | CRM `POST U/calls` vs voice-ai `POST /v1/calls`; CRM call campaigns vs `/v1/campaigns`; CRM `U/workflows` vs `/v1/workflows`; CRM `U/knowledge-sources` vs `/v1/knowledge-bases/{id}/sources` |
| Business logic placement | Controllers stay thin (implemented `@ApiRoute` binding); state machines (`quote-state.ts`, voice-ai `calls/state-machine.ts`) are pure modules called by services |
| Transactional operations | Listed in [domain model §8](01-domain-model.md#8-cross-module-relationships-that-drive-transactions); each is one service method in one `TenantDb.run` transaction with audit + outbox |

## 4. Security and SaaS readiness

| Area | State | Gap / action |
| --- | --- | --- |
| Tenant isolation | Implemented: RLS on all org tables, non-owner `NOBYPASSRLS` role, test that every `org_id` table has a policy, zero rows without context | Add unit-level policies and composite FKs (database audit §4) |
| Authentication | Implemented: scrypt, HMAC session token, token version, Redis denylist, equal responses for unknown email / wrong password, login rate limit | Add reset, verification, invitations; session idle timeout from org policy |
| Authorisation | Implemented: module + level guard, data scope in session, fail-closed routes | Add CRM modules, `manage` level, unit access, owner-only rules (quote threshold) in services |
| CSRF / cookies | Implemented (`x-requested-with` header, first-party cookie through Next rewrite) | Cal-Ria-M must call the API through the same rewrite |
| Input validation | Implemented (zod per route, responses checked outside production) | — |
| SQL injection | Drizzle parameterised queries; no raw string SQL in code read | Lint rule against `sql.raw` with user input |
| File uploads | Designed: presigned PUT, type/size allow-list, scan | Implement with files module |
| Webhooks | Designed: HMAC signatures both directions, replay window | — |
| Workers | Pattern implemented (`TenantDb.as`) | Job payload schema with org/unit/actor in contracts |
| Secrets | `.env` git-ignored; `.env.example` lists keys; integration credentials AES-GCM (designed) | Production: AWS Secrets Manager + KMS key for credential encryption |
| Audit | Implemented (append-only grant) | Unit id, actor type; FK delete rule (C-08) |
| Rate limiting | Login implemented | Public portal, webhooks, API keys |
| Data export / deletion | Designed (DPDP: deletion pseudonymises calls, removes recordings/utterances) | Org export endpoint, contact erasure endpoint |
| Backup / recovery | Designed (RDS PITR) | Restore drill runbook |
| Admin access | Platform staff separate from org roles | Platform role and audited platform endpoints not built |
| Plans, entitlements, usage billing, seats, storage, AI/telephony charges | UI needs: plan + commercial terms, usage list, platform entitlement switches, seat/record limits shown | Build ledger (`usage_events`) and limits check now; invoicing, payments and per-org overrides are **future** (no UI) |

## 5. AI integration boundary review

Compared [06-ai-service-boundary.md](06-ai-service-boundary.md) with the implemented `voice-internal.ts` contracts and
voice-ai `api-contracts.md` §4.

| Contract element | Implemented / designed in voice-ai | CRM plan | Baseline |
| --- | --- | --- | --- |
| Service-to-service auth | API→voice service token; voice→API per-call HS256 token (org, call, tools, exp) | service_clients + grant JWT | **voice-ai design** (simpler, already in contracts plan) |
| Call start | `POST voice/calls`, idempotency key = callId, agent version config, voice profile, minimal contact context, call token, limits | same intent | voice-ai, plus `businessUnitId`, `leadId` in context |
| Events | `POST /internal/calls/:id/events` batch ≤ 200, `seq` + `idempotencyKey`, types status/utterance/turn metrics/usage (**implemented schemas**, Pydantic generated) | similar | voice-ai |
| Heartbeat, worker loss | `/internal/calls/:id/heartbeat` every 5 s; `worker_lost` after 10 s | watchdog | voice-ai |
| Tools during calls | `/internal/tools/:toolKey` with per-tool-call idempotency | proposals only | both: tools for in-call actions allowed by the agent; **CRM record changes from AI go through `action_proposals`** unless the tool is explicitly low-risk (callback, booking an appointment slot) |
| Post-call analysis | NestJS post-call job (summary, outcome, extracted fields pending review) | AI service result | voice-ai (LLM port called from NestJS jobs); Python only for media and document parsing |
| Document AI | Earlier decision summary: PDF/DOCX/image parsing as Python background jobs | DocumentJob/Result | Keep CRM contract; add to `packages/contracts/ai` when built |
| Usage | `usage` event kinds | `INT/usage` | voice-ai event kind, written to merged `usage_events` |
| Correlation, retries, timeouts | correlation id on spans; idempotent events; failure behaviour table (STT/LLM/TTS fallbacks, API down → buffer) | similar | voice-ai |
| Versioning | additive within `/v1`, generated models committed, CI drift check | `contracts/ai` | voice-ai |
| Media path | carrier ↔ Python ↔ Sarvam/LLM over WebSockets; never through NestJS | same | **Validated** |
| No DB access from Python | voice worker has no DB credentials | same | **Validated** |

Event-driven boundary: appropriate. Control commands are synchronous HTTP with idempotency; state flows back as
batched events; CRM side effects run from the outbox. Redis Streams only if event volume requires it.

## 6. Verdict

The backend architecture is **ready**; D14 (one backend extending voice-ai) was approved and implemented on 18 Dec — the backend is `cal-ria-m-backend`, the Python service `cal-ria-m-ai`. Remaining
work before the first CRM module: extend identity/access (C-28, invitations, reset, unit access), composite FKs and
unit-level RLS, audit FK rule (C-08).
