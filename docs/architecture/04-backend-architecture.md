# Phase 3 · Backend architecture and repository structure

> **Revalidated 18 Dec 2026.** This document is part of the baseline. Items changed by the revalidation are marked inline with their register id; see the [corrections register](12-corrections-register.md) and [database audit](09-database-audit.md). Where this page and the audit disagree, the audit wins.

Status: **Designed · approval checkpoint**. API detail: [API inventory and UI mapping](05-api-inventory.md).

## 1. Stack decision

| Layer | Baseline | Decision | Reason / challenge |
| --- | --- | --- | --- |
| Web | Next.js + React + TS | **Keep** (Next 15, React 19 already in place) | The redesigned UI is a client SPA under `/` with hash routes plus two public routes; it does not need SSR. Keep it as is; real URL routes are an optional later step. |
| Server state | TanStack Query | **Keep** (already a dependency, used by billing) | Replaces Zustand for server data; Zustand stays for UI-only state (menus, theme, drafts). |
| API | NestJS + Fastify | **Keep** | Modular monolith with DI, guards, interceptors; Fastify for throughput and schema-friendly routing. |
| Validation and contracts | — | **Zod in `packages/contracts`** (D7) | The UI already validates with Zod. One schema set serves Nest pipes, OpenAPI generation (`zod-openapi`) and the web client; no duplicated DTO classes. |
| Data access | — | **Drizzle ORM + SQL migrations** (D6) | Composite FKs, partial indexes, check constraints and RLS policies are first-class; every request runs in one transaction with `SET LOCAL`. Prisma is the alternative: better tooling, weaker RLS/transaction-per-request ergonomics and partial-index support. |
| Database | PostgreSQL | **PostgreSQL 17** | See [database design](02-database-design.md). |
| Jobs | Redis + BullMQ | **Keep** | Delayed reminders, retries with backoff, rate-limited dispatch, repeatable jobs. |
| Auth | — | **Built-in auth module** (D8): argon2id passwords, email verification, reset, invitations; 15-min access JWT + rotating refresh token in an httpOnly, SameSite=Lax cookie; tenant switch re-issues tokens | No per-user vendor cost; India-friendly OTP and Google sign-in can be added; SAML/SSO for enterprise later via a broker (WorkOS/Keycloak). |
| Files | Object storage | **S3-compatible** + presigned PUT/GET, ClamAV scan job | |
| Observability | — | pino (JSON logs, redaction), OpenTelemetry traces, Prometheus metrics, Sentry for errors | |
| AI (later) | Python FastAPI | **Keep, Phase 10** | Separate deployable; NestJS remains the system of record ([boundary](06-ai-service-boundary.md)). |

No microservices: one API deployable and one worker deployable built from the same NestJS codebase.

## 2. Repository structure

> **Superseded (C-01, C-20, D9 withdrawn).** Cal-Ria-M stays a frontend repository. The backend layout is voice-ai's implemented monorepo (`apps/api`, `apps/worker`, `packages/{domain,db,contracts,config}`, `services/voice`); see the [revalidation report §4](08-revalidation-report.md#4-backend-workspace-decision). The module list in §3 still applies, placed under `packages/domain/src/<module>`.

Derived from the UI: 23 domain modules map onto the screens in the [UI inventory](../audit/01-ui-inventory.md);
`packages/domain` holds logic that already runs in the browser and must give identical results on the server
(quotation pricing, draft validation, matching score, phone normalisation, recurrence).

```
cal-ria-m/
├── apps/
│   ├── web/                         Next.js app, moved unchanged from the repo root (app/, src/, components/,
│   │   │                            styles/, public/, tests/). Business screens stay where they are.
│   │   └── src/api/                 NEW: typed HTTP client (generated from OpenAPI) + TanStack Query hooks per module
│   │       ├── client.ts            fetch wrapper: cookies, CSRF header, problem+json errors, request id
│   │       ├── query-keys.ts        one key factory: [tenant, unit, module, …]
│   │       └── <module>.ts          useLeads(), useMoveStage(), useQuote(), … implementing today's service interfaces
│   └── api/                         NestJS (Fastify)
│       ├── src/
│       │   ├── main.ts              HTTP entrypoint
│       │   ├── worker.ts            Worker entrypoint (BullMQ processors, outbox relay, schedulers) — same modules
│       │   ├── app.module.ts
│       │   ├── kernel/              cross-cutting, no business rules
│       │   │   ├── config/          typed env (zod), feature flags
│       │   │   ├── database/        Drizzle client, TenantTransaction (AsyncLocalStorage), RLS context setter
│       │   │   ├── auth/            JWT guard, session service, CSRF guard, service-client auth (AI, webhooks)
│       │   │   ├── access/          PermissionGuard, @Can('leads.update'), scope resolver, membership cache
│       │   │   ├── http/            zod validation pipe, problem+json filter, pagination, idempotency interceptor
│       │   │   ├── outbox/          OutboxWriter, relay processor, event registry
│       │   │   ├── queue/           BullMQ module, job context (tenant, actor, correlation)
│       │   │   ├── audit/           AuditWriter
│       │   │   ├── files/           storage adapter (S3), presign, scan processor
│       │   │   ├── notifications/   in-app notifications + fan-out
│       │   │   ├── usage/           metering writer
│       │   │   └── observability/   logger, tracing, metrics
│       │   └── modules/             one folder per domain module (table below)
│       │       └── quotations/      example layout (flat until a file passes ~400 lines)
│       │           ├── quotations.module.ts
│       │           ├── quotations.controller.ts        /business-units/:unit/quotes …
│       │           ├── quote-approvals.controller.ts
│       │           ├── quote-portal.controller.ts      public /portal/quotes/:token …
│       │           ├── quotations.service.ts           use cases, transactions, events
│       │           ├── quote-state.ts                  state machine (pure)
│       │           ├── quotations.repository.ts        Drizzle queries
│       │           ├── quotations.events.ts            event names + payload schemas
│       │           ├── quote-documents.processor.ts    PDF/DOCX rendering job (worker only)
│       │           └── quotations.service.spec.ts
│       └── test/                    integration + e2e (Testcontainers Postgres/Redis), RLS negative tests, fixtures
├── packages/
│   ├── contracts/                   zod request/response schemas per module, error codes, permission keys,
│   │                                OpenAPI document builder, generated `openapi.json` + TS types for web
│   ├── db/                          drizzle schema (platform, app, audit), migrations/*.sql, rls/*.sql,
│   │                                seeds (catalogue, permissions, plans, demo tenant), test factories
│   ├── domain/                      pure TS shared by web and api: pricing (from quote-pricing.ts), draft issues,
│   │                                quotation transitions, stage categories, matching score, phone/E.164, recurrence
│   └── tooling/                     tsconfig/eslint presets
├── services/
│   └── ai/                          Phase 10 only (Python FastAPI). Not created before the readiness gate.
├── infra/
│   ├── docker-compose.yml           postgres 18, pgbouncer, redis, minio, mailpit, clamav
│   └── deploy/                      container images, migration job, environment templates
└── docs/                            audit, architecture, runbooks
```

Workspace tooling: npm workspaces (the repo already uses npm) + Turborepo for task caching.
Moving the Next app to `apps/web` is a `git mv` (history kept); scripts and Playwright paths are updated in the
same commit. **This restructure needs agreement from the repository owner (decision D9).**
Alternative with zero moves: keep the Next app at the root and add `api/`, `packages/` beside it.

## 3. Domain modules (NestJS) and their mapping

| Module | Owns tables | Screens (UI inventory ids) |
| --- | --- | --- |
| platform | partners, tenants, plans, features, entitlements, support_requests, platform_settings, platform_staff | Platform administration (all tabs), tenant status |
| identity | users, user_sessions, auth_tokens, service_clients | Sign-in, sign-up, forgot/reset, onboarding step 1, profile |
| access | memberships, roles, role_permissions, role_assignments, agent_profiles, channel_partners, org_policies | Administration → Members, Permissions; demo role; Agents & team; Security and data |
| org | business_units, branches, departments, teams, team_members, business_unit_branches | Business type switcher, onboarding, Teams |
| configuration | industry catalogue (read), business_unit_modules, business_unit_settings, pipelines, pipeline_stages, field_definitions, custom_object_definitions, number_sequences | Settings: Workspace, Industry, Data model, Pipelines, Navigation, Dashboards, Notifications |
| crm | parties, contacts, accounts, lead_sources, leads, lead_stage_history, lead_assignment_history, lead_attribution, activities, saved_views, record_favourites, import/export jobs | Home, Leads (table/board/list), lead page, Customers, Deals, command search |
| consent | contact_consents | Consent checkboxes everywhere, opt-out |
| intelligence | verification_checks, duplicate_reviews, research_jobs, research_results | Lead intelligence, Research studio |
| qualification | qualification_question_sets, qualification_questions, lead_qualifications | Lead qualification, requirements panel |
| scheduling | tasks, task_reminders | Tasks, Calendar, follow-ups, Operations task creation |
| calling | calls, call_transcript_segments, call_campaigns, call_campaign_members, voice_agents, call_handover_requests | Calls (overview, desk, today, history, campaigns, call page), Voice studio |
| communications | conversations, messages, conversation_reads, message_templates | Inbox, communication templates, property WhatsApp log |
| catalog | catalog_items, price_items, price_item_versions | Catalogue, Price books |
| quotations | quotes, quote_versions, quote_lines, quote_events, quote_approvals, quote_responses, document_templates (+versions), share_links (quote) | Quotations register, composer, viewer, templates, approval rules, portal `/quote/:token` |
| commerce | bookings, payment_schedule_items, payments | Bookings, Payments, Reservations, receipts |
| operations | projects | Delivery/Operations, handover |
| real-estate | property_projects, property_units, property_unit_events, lead_property_requirements, property_shortlists, site_visits, site_visit_slots | All `#estate/*` screens, visit portal `/visit/:token` |
| marketing | marketing_campaigns | Marketing, Analytics attribution |
| integrations | integration_connections, integration_runs, inbound_events | Marketing → Integrations, Administration → Integrations, Property integrations, capture webhook |
| automation | automation_rules, workflows, workflow_versions, automation_runs, automation_run_steps | Automation studio, Property rules |
| knowledge | knowledge_collections, knowledge_sources | Knowledge base, Business memory |
| assistant | assistant_threads, assistant_messages, action_proposals, owner_assistant_accounts, ai_agents, ai_agent_runs | Copilot drawer, WhatsApp owner assistant, Agent studio |
| analytics | materialised views only | Home KPIs, Analytics, Marketing, Calls overview, Quotation reports, Real estate overview |
| billing | org_subscriptions (tenant view), usage_events | Subscription and usage |

Dependency rule: a module calls another module only through its exported service interface (never its
repository); circular imports are blocked by an ESLint boundaries rule. Cross-module side effects go through
outbox events.

## 4. Request lifecycle

```mermaid
sequenceDiagram
  participant W as Web (TanStack Query)
  participant F as Fastify
  participant G as Guards
  participant S as Service
  participant DB as PostgreSQL
  participant Q as Outbox relay → BullMQ
  W->>F: PATCH /v1/business-units/{u}/leads/{id}/stage (cookie, X-CSRF, If-Match: 7)
  F->>G: request id, auth (session → user, tenant, membership)
  G->>G: permission leads.update@scope, unit allowed, zod body
  G->>S: moveStage(ctx, id, {stageId, outcome, nextAction})
  S->>DB: BEGIN; set_config(app.org_id, app.bu_ids …, true)
  S->>DB: select … for update (RLS) / check row_version = 7
  S->>DB: update lead, insert stage history, activity, outbox, audit
  S->>DB: COMMIT
  S-->>W: 200 lead (row_version 8)
  Q->>DB: poll unpublished outbox (SKIP LOCKED)
  Q->>Q: lead.stage_changed → automation, notifications, dashboard cache bust
```

## 5. API conventions

> **Revised (C-03)** — use the implemented conventions: base `/v1`, `{items, nextCursor}`, `sort=field:asc|desc`, error body `{error:{code,message,details,requestId}}`, routes declared in `packages/contracts/src/routes.ts`.

- Base path `/v1`. Business-unit data under `/v1/business-units/{unitId}/…`; tenant data under
  `/v1/tenant/…`; platform under `/v1/platform/…` (platform staff only); public under `/v1/public/…`;
  machine callbacks under `/v1/internal/…` (service-client auth).
- JSON, camelCase, ISO-8601 dates, money as `{ "amountPaise": 9800000, "currency": "INR" }` in requests and responses.
- Lists: `?cursor=&limit=` (max 100), `?filter[stage]=…&filter[owner]=me`, `?sort=-createdAt`, `?q=` search;
  response `{ data: [], nextCursor, total? }` (total only where the UI shows counts; tab counts use `/counts`).
- Concurrency: every mutable resource returns `rowVersion`; updates send `If-Match` (409 `version_conflict`).
  Quotations additionally use `expectedVersion` (document version), as the UI already does.
- Idempotency: `Idempotency-Key` header required on POSTs that create money, documents, messages, calls or
  state transitions; 24 h replay window.
- Errors: RFC 9457 `application/problem+json` `{type, title, status, code, detail, errors[{path, message}], requestId}`.
  Codes are stable (`lead_not_found`, `stage_not_in_pipeline`, `quote_locked`, `consent_required`,
  `payment_exceeds_outstanding`, `permission_denied`). Cross-tenant ids return **404**, never 403.
- OpenAPI 3.1 generated from `packages/contracts`, published at `/api/docs` (non-production) and committed as
  `openapi.json`; CI fails on unreviewed breaking changes (`oasdiff`).

## 6. Authentication, sessions, tenant resolution

> **Revised (C-03, C-11)** — implemented: scrypt, HMAC session token (cookie or bearer), token version + Redis denylist, `x-requested-with` CSRF header, switch-org re-issues the token. Add reset, verification, invitations.

1. Sign-in → `user_sessions` row; access JWT (sub, sid, tenant, membership, 15 min) + refresh cookie (30 days,
   rotated; reuse detection revokes the chain).
2. Tenant switch (`POST /auth/switch-tenant`) re-issues tokens for another membership of the same user.
3. Business unit is chosen per request (path). The guard checks the membership can see that unit.
4. Session timeout from `org_policies.session_minutes` (idle) enforced at refresh.
5. CSRF: double-submit token header on state-changing requests (cookies are SameSite=Lax).
6. Rate limits (Redis): sign-in 5/min/IP+email, public portal 30/min/token, webhooks per connection.

## 7. Transactions

Each use case is one transaction with all related writes, the audit entry and outbox events
([list](01-domain-model.md#8-cross-module-relationships-that-drive-transactions)). External calls (WhatsApp,
telephony, email, AI service, PDF rendering) never happen inside the transaction; they are jobs triggered by the
committed outbox event. Money writes use `SERIALIZABLE` with retry (3 attempts) on serialisation failure.

## 8. Queues and jobs

| Queue | Producer | Work | Retry |
| --- | --- | --- | --- |
| outbox-relay | repeatable (1 s) | publish committed events to topic queues | infinite, backoff |
| notifications | events | in-app notifications, email/WhatsApp notices | 5, exp |
| reminders | task/visit/booking create/update | delayed jobs at `remind_at` | 5 |
| automation | `lead.*`, `visit.*`, `booking.*`, schedules | evaluate rules/workflows, enqueue actions | 3 |
| messaging-dispatch | message queued | send via provider, update status | 8, exp, provider rate limit |
| calling | call requested | create call with telephony / AI service | 3 |
| imports / exports | user request | CSV parse, validate, upsert in batches of 500 | 1 + resume |
| documents | quote delivered/exported, payment | render PDF/DOCX, store file | 3 |
| files-scan | file uploaded | antivirus, mime sniff, image strip EXIF | 3 |
| analytics-refresh | repeatable (5 min) | refresh materialised views concurrently | — |
| retention | nightly | purge by tenant policy | — |
| usage-rollup | hourly | aggregate usage_events for billing | — |
| integrations-sync | repeatable per connection | pull campaigns/leads from connected providers | 5 |

Every job payload: `{tenantId, businessUnitId, actorId, correlationId, idempotencyKey, ...}`; processors run inside
the same tenant transaction wrapper as HTTP requests.

## 9. Events (outbox catalogue)

`lead.created`, `lead.updated`, `lead.stage_changed`, `lead.assigned`, `lead.deleted`, `qualification.saved`,
`task.created`, `task.due`, `task.completed`, `call.requested`, `call.completed`, `message.queued`, `message.received`,
`quote.saved`, `quote.submitted`, `quote.approved`, `quote.rejected`, `quote.delivered`, `quote.viewed`,
`quote.accepted`, `quote.handover_created`, `booking.reserved`, `booking.confirmed`, `booking.closed`,
`booking.cancelled`, `payment.recorded`, `visit.offered`, `visit.confirmed`, `visit.completed`, `inbound.received`,
`access.changed`, `config.changed`, `file.uploaded`. Payload schemas live in `packages/contracts/events`.

## 10. Logging, audit, monitoring

- Structured logs with `requestId`, `tenantId`, `unitId`, `membershipId`; PII fields (phone, email, message bodies,
  transcripts) redacted by the logger.
- `audit_log` for security-relevant and business-significant changes (access, configuration, records create/update/
  delete, quote and money transitions, exports, platform staff actions).
- Health: `/health/live`, `/health/ready` (DB, Redis, storage). SLO alerts on p95 latency, 5xx rate, queue lag,
  outbox lag, failed jobs.

## 11. Testing strategy

| Level | Tooling | Scope | Gate |
| --- | --- | --- | --- |
| Pure domain | Vitest | `packages/domain` (pricing parity with today's UI results, transitions, matching) | 100 % of branches in pricing and state machines |
| Service | Vitest + Testcontainers (Postgres 17, Redis) | each use case incl. transaction contents, outbox, audit | every endpoint |
| RLS / tenancy | SQL + API tests with two seeded tenants and two units | negative cases in [design §4](02-database-design.md#4-tenant-isolation) | must pass before Phase 7 |
| API e2e | Fastify inject | auth, validation, errors, idempotency, pagination | every controller |
| Contract | OpenAPI diff + zod round-trip | breaking change detection | CI |
| Web | existing Playwright suites re-pointed at the API with the demo seed | every UI interaction in the inventory | Phase 8 |
| Load | k6 | lead list, search, stage move, quote save at 200 rps | before launch |

## 12. Environments and deployment

- Local: `docker compose up` (postgres, pgbouncer, redis, minio, mailpit, clamav), `npm run dev` (turbo: web + api + worker).
- CI (GitHub Actions): install → lint → typecheck → unit → integration (containers) → build → OpenAPI diff →
  migration dry-run against a copy of staging schema.
- Staging and production: containers for web, api, worker; managed PostgreSQL in an Indian region (e.g. AWS
  ap-south-1, Mumbai) with PITR; managed Redis; S3; secrets in the cloud secret manager; migrations run as a
  one-off job before the API rolls out; blue/green or rolling deploy.
- Environment variables (`packages/contracts`-validated): `DATABASE_URL` (pooled), `DATABASE_MIGRATION_URL`
  (direct, owner role), `REDIS_URL`, `S3_*`, `JWT_*`, `COOKIE_*`, `APP_ORIGIN`, `MAIL_*`, `SENTRY_DSN`,
  `OTEL_*`, `AI_SERVICE_URL` (Phase 10).

## 13. Frontend integration approach (Phase 8)

The prototype already isolates writes behind service interfaces in `src/business/contracts.ts`, `src/crm.ts`
(`CRMService`) and `src/real-estate/model.ts` (`IncomingLeadService`, `SiteVisitService`, …). Phase 8 replaces
each mock implementation with an HTTP implementation backed by TanStack Query, screen by screen, keeping the
components and layouts. Zustand keeps only UI state (open menus, theme, unsaved composer drafts with the
existing local recovery). Mock data and `extra.*` blobs are deleted per module once its screens use the API.
Demo-only controls (demo role switcher, "Reset demo data", "simulated" badges) move behind a demo-tenant flag.
