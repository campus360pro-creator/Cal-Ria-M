# Cal-Ria-M platform plan · architecture baseline (review package)

Status on 18 Dec 2026: **Phase 0 audit complete, Phases 1–3 designed, revalidation complete, D14 approved and implemented.**
Repositories: **`Cal-Ria-M`** (frontend) · **`cal-ria-m-backend`** (the single Node backend, formerly `voice-ai`) ·
**`cal-ria-m-ai`** (Python AI service). No CRM business module, schema change or migration has been written yet; see the
[revalidation report](08-revalidation-report.md).

**Source of truth:** this folder. Order of precedence when documents disagree: [corrections register](12-corrections-register.md)
→ [database audit](09-database-audit.md) / [backend audit](11-backend-audit.md) → documents 01–07 (which carry inline
revalidation notes). `voice-ai/docs` remains the source for telecalling internals; root `AI-CRM/docs` is historical.

## Documents

| Phase | Document | Content |
| --- | --- | --- |
| 0 | [Repository audit](../audit/00-repository-audit.md) | Stack, state, routes, what is real/simulated/disconnected, reuse plan, security observations |
| 0 | [UI interaction inventory](../audit/01-ui-inventory.md) | Route inventory, navigation map, nested screen hierarchy, dialogs/drawers, forms, role matrix, business-type matrix |
| 0 | [Coverage tracker](../audit/02-coverage.md) | Crawl and test numbers, failures, what was not exercised |
| 0 | Interaction logs: [real estate](../audit/interactions/habitat.md) · [interiors](../audit/interactions/studio.md) · [education](../audit/interactions/academy.md) · [healthcare](../audit/interactions/clinic.md) · [sales & services](../audit/interactions/hq.md) · [loans](../audit/interactions/lending.md) | Every distinct control clicked, with screenshots in `docs/audit/evidence/` |
| 1 | [Domain model](01-domain-model.md) | Tenant hierarchy, business type vs business unit, access model, entities, conflicts resolved, transactions |
| 2 | [Database design](02-database-design.md) | Schemas, conventions, 10 domain ERDs + consolidated, RLS, lifecycle, indexing, scale path, migrations |
| 2 | Data dictionary [1](03-data-dictionary.md) · [2](03b-data-dictionary-crm.md) · [3](03c-data-dictionary-revenue.md) · [4](03d-data-dictionary-platform-services.md) | 121 tables, columns, types, constraints, indexes, UI reason |
| 3 | [Backend architecture](04-backend-architecture.md) | Stack decisions, repository folder tree, modules, request lifecycle, API conventions, auth, queues, events, testing, deployment |
| 3 | [API inventory and UI mapping](05-api-inventory.md) | Every UI interaction → endpoint → service → tables → permission; permission catalogue |
| 3 | [AI service boundary](06-ai-service-boundary.md) | Contracts only; nothing built until the readiness gate |
| 3 | [Roadmap and tracker](07-implementation-roadmap.md) | Phase plan, Phase 5 tasks, readiness scorecard, risks |
| R | [Revalidation report](08-revalidation-report.md) | Workspace inventory, backend status, UI revalidation, backend workspace decision, readiness, answers |
| R | [Database audit](09-database-audit.md) | Table-by-table and column audit, relationship audit (cardinality, FK, delete rules), tenancy, industry config, revised baseline (139 tables) |
| R | [UI-to-database coverage](10-ui-database-coverage.md) | 134 screen actions mapped to tables/columns/relationships |
| R | [Backend audit](11-backend-audit.md) | Stack, module inventory, API coverage, security and SaaS readiness, AI contract review |
| R | [Corrections register and decision log](12-corrections-register.md) | 30 findings, decision log D1–D14, open questions |

Earlier prototype documents (`docs/PRODUCT_SPEC.md`, `ARCHITECTURE.md`, `API_CONTRACTS.md`, …) describe the
browser prototype and stay as history; this folder supersedes them for the backend.

## Headline findings

1. The Cal-Ria-M repository is a complete **browser-only prototype**: no backend, database, real auth or integrations.
   Typecheck, lint (0 errors) and production build pass; existing Playwright suites pass 54/55 (one
   colour-contrast failure on the Call desk).
2. The UI already models **one organisation running several business types** (the header switcher). The backend
   makes it explicit: *tenant → business units (one business type each) → records*.
3. Several settings screens **save values that nothing uses** (dashboard widgets, permission matrix, member
   directory, notifications, time zone, security policy cap, entitlements). The backend gives each a real effect.
4. Several concepts exist **twice or three times** (quotes, bookings/reservations, calls, automation, integrations).
   The schema unifies them.
5. Pricing, quotation transitions, reservation and visit rules are already written as pure TypeScript and can
   become shared server code, so totals and rules stay identical.

6. **Revalidation:** the workspace already contains `voice-ai/`, a tested NestJS + Drizzle + RLS backend foundation
   (28/28 tests green on 18 Dec) whose designed telecalling domain the first plan had duplicated. It is now the single backend
   (`cal-ria-m-backend`); its Python part is the separate `cal-ria-m-ai` repository.

## Decisions that need your approval

Revalidated status of each decision is in the [decision log](12-corrections-register.md#architecture-decision-log).

| # | Decision | Recommendation (after revalidation) |
| --- | --- | --- |
| **D14** | **Where the CRM backend lives** | **Approved and done:** one Node backend (`cal-ria-m-backend`), Python AI service in its own repository (`cal-ria-m-ai`), Cal-Ria-M stays the frontend |
| D1 | Business type attaches to the business unit | Validated |
| D2 | One lead record; person in contacts | Validated |
| D3 | Customer sharing across business units | **Revised:** org-wide contacts (voice-ai model) + `contact_business_units` for unit-specific owner, fields, tags; units only see contacts they hold |
| D4 | Data placement rule | Validated |
| D5 | Unify duplicated concepts | Validated, extended to voice-ai's tables |
| D6 | Drizzle ORM | Validated (implemented) |
| D7 | Zod contracts | Validated (implemented) |
| D8 | Built-in auth | Validated with the implemented session design; add reset, verification, invitations |
| D9 | Move Cal-Ria-M into a monorepo | **Withdrawn** |
| D10 | Database | **Revised:** PostgreSQL 17 + pgvector (implemented), ap-south-1 |
| D11 | Keep hash routes during integration | Validated |
| D12 | Demo tenant mode | Validated |
| D13 | Deterministic server versions of AI-looking features before the AI phase | Validated |

Still open: the clarifications Q3–Q7 in the [register](12-corrections-register.md#questions-that-need-an-answer).
