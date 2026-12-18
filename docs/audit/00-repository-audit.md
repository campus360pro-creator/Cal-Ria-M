# Phase 0 · Repository and source audit

Audited: `main` at `b64ada5` ("Redesign shell and core flows around business types", 16 Dec 2026), 15 commits,
306 tracked files, ~6 000 lines of application TypeScript in `src/` and `app/`. No code was changed.
Screen-level findings: [UI inventory](01-ui-inventory.md). Evidence: `docs/audit/evidence/`.

## 1. Verdict

> **Revalidation (18 Dec, C-01):** this verdict is about the Cal-Ria-M repository only. The surrounding workspace contains a tested backend foundation (`../../voice-ai`) and another product's backend (`../../crm`); see the [revalidation report](../architecture/08-revalidation-report.md#1-workspace-inventory-deliverable-a).

Cal-Ria-M is a **complete, browser-only product prototype**. Every screen works against an in-browser store;
nothing is persisted on a server. There is **no backend, no database, no real authentication and no external
integration** in this repository. The code is nonetheless a strong specification: domain types, service
interfaces, validation and state transitions already exist in TypeScript and can be ported almost one-to-one.

| Check (run on 18 Dec 2026) | Result |
| --- | --- |
| `npm install` | OK after installing the missing `@tanstack/react-query` that `package.json` declares |
| `npm run typecheck` | Pass |
| `npm run lint` | 0 errors, 10 warnings (unused vars incl. the unused `Dashboard` component) |
| `npm run build` (isolated `.next-build`) | Pass; `/` 341 kB first load, `/quote/[token]`, `/visit/[token]` dynamic |
| Playwright suites | 8 spec files present (CRM, sales, business, real estate, redesign, a11y, refinement); see UI inventory §8 for the run |

## 2. Architecture as built

| Aspect | Finding |
| --- | --- |
| Framework | Next.js 15.5 App Router, React 19.2, TypeScript 5.9 strict, Tailwind 4, BoardUI (source-owned components on react-aria-components) |
| Routing | One client page at `/` renders `Shell`; navigation uses **hash routes** (`#leads/hq-0`, `#estate/inventory~cedar:cedar-1`). Two App Router pages: `/quote/[token]`, `/visit/[token]` (customer-facing). |
| Code splitting | `next/dynamic` per module (settings, studios, quotations, workspaces, real estate, modules) |
| State | Zustand store `useCRM` persisted to `localStorage` key `cal-ria-workspaces-v1` (version 3 with migrations). Other keys: `cal-ria-m-platform`, `calriam:appearance`, `quote-view:<unit>`, `quotation-recovery:*` (composer autosave) |
| Server state | TanStack Query used only by the billing screen against a mock service |
| Forms | react-hook-form + Zod for the lead form; elsewhere uncontrolled `FormData` forms with inline checks |
| Auth | Simulated dialog (sign in/up, forgot/reset, 4-step onboarding). Role is a demo dropdown (`Owner, Admin, Manager, Executive, Viewer, Super Admin`) |
| Data | Seeded per business unit from `src/crm.ts`, `operations-data.ts`, `business/model.ts`, `real-estate/model.ts` |
| Multi-tenancy | Six seeded "workspaces", each a business type with its own sample organisation name. Store scoping helper `scoped(scope)` checks `workspaceId + org`. Platform screen groups workspaces by `org`. |
| Integrations | None. WhatsApp, calls, email, payments, portals, AI are explicitly labelled *simulated* |
| Environment | No `.env`. Variables: `CRM_BUILD_DIR`, `CRM_TEST_URL`, `CRM_CHROME_PATH` (build/test only) |

## 3. Source map

| File | Lines | Responsibility |
| --- | --- | --- |
| `src/shell.tsx` | 207 | Header, business-type switcher, 6 top tabs + More, sub-navigation, search palette, quick create, notifications, profile/demo role, Copilot, page router |
| `src/crm.ts` | 157 | Types (Lead, Workspace, Field, Template), 15 industry templates, 6 seed units, store, `leadInput` Zod schema, `CRMService` mock |
| `src/home.tsx` | 112 | Overview (KPIs, call next, agenda, pipeline, activity, team) |
| `src/records.tsx` | 340 | Leads table/board/list, filters, saved views, import/export, bulk actions, lead editor, stage-move dialog, lead page |
| `src/modules.tsx` | 528 | Generic operational pages: customers (people/companies), tasks, calendar, catalogue, bookings, payments, marketing, analytics, inbox |
| `src/studios.tsx` | 581 | Lead intelligence, research, automation (React Flow), agent studio, knowledge, voice studio, Copilot |
| `src/settings.tsx` | 817 | Workspace settings (9 tabs), Administration (6), Platform (7), Auth + onboarding |
| `src/business/*` | ~1 900 | Qualification, calls (overview, desk, today, page, campaigns), quotations (register, composer, viewer, templates, price books, portal, pricing, export), operations, owner assistant, memory, security, commercial |
| `src/real-estate/*` | 604 | Property overview, intake, inventory, matching, visits, reservations, team, rules, integrations, visit portal |
| `src/demo.tsx` | 84 | Presenter guide (15 real-estate stops, 8 universal) |
| `components/` | 34 base + 3 app + 4 foundation | BoardUI: accordion, avatar, badges, buttons, command palette, context menu, date picker, drawer, dropdown, file upload, input, kbd, meter, modal, notification, number field, pagination, progress, search field, select, skeleton, spinner, switch, table, tabs, tooltip; dashboard chart cards; direction, icons, scroll fade |

## 4. Existing contracts worth keeping

- `src/business/contracts.ts`: `QualificationService`, `TelecallingService`, `QuotationService`
  (save with `expectedVersion`, transition), `PriceBookService`, `TemplateExtractionService`,
  `OperationsService.handover`, `CustomerDeliveryService` (preview, respond), `BusinessMemoryService`,
  `AssistantService`, `BillingService`, `CalculationService`, `AccessControlService`, `StorageAccessService`,
  `SecuritySettings`.
- `src/crm.ts`: `TenantScope {organisationId, workspaceId}`, `CRMService`, `PermissionContext`, `AIActionPreview`.
- `src/real-estate/model.ts`: `IncomingLeadService`, `SiteVisitService`, `PropertyReservationService`,
  `PropertyMatchingService`, `RealEstateWebhook`.
- `src/business/quote-pricing.ts`: exact decimal pricing with BigInt paise, tax-inclusive handling, rounding,
  amount in words (Indian numbering) — move to `packages/domain` unchanged.
- Business rules already coded: quotation state machine and edit locks, archive/delete eligibility, owner
  threshold approval, below-cost reason, draft completeness checks, portal expiry, reservation expiry and
  payment ≤ outstanding, visit slot availability vs agent hours and double booking, assignment strategies,
  rule stop conditions (consent, opt-out, responded, attempt limit, business hours), duplicate detection by
  normalised phone/email, CSV parsing with formula-injection protection, recurrence on task completion.

## 5. What is real, simulated, or disconnected

| Category | Items |
| --- | --- |
| **Works locally (logic complete)** | Lead CRUD, stage moves with outcome/next action, bulk actions, CSV import/export, saved views, lead timeline/notes/follow-ups, qualification, tasks/calendar with recurrence and drag reschedule, quotation lifecycle (versions, approval, delivery, portal response, handover, duplicate/archive), price books and templates, bookings/payments with balance checks, real-estate inventory → matching → visits → cost sheet → reservation → booking → closure, agent routing, campaigns, workflow editor validation and test traces, knowledge test answers |
| **Simulated by design** | All calls and transcripts, WhatsApp/email/SMS sends, AI quote assistant, Copilot, owner assistant, verification checks, research results, template extraction, voice notes, payments, connector tests, sign-in |
| **Saved but not used anywhere (disconnected configuration)** | Dashboard widget selection (only the unused `Dashboard` component reads it), time zone and locale, notification preferences, member directory (owners are a hard-coded list), permission matrix (role checks are hard-coded), custom objects, communication templates (inbox uses its own two templates), Security policy (`approvalLimitInr` is not used by approval rules), entitlements and maintenance flag, integration drafts |
| **Dead code** | `Dashboard` in `src/dashboard.tsx` (replaced by `Home`), unused imports flagged by lint |

The disconnected items are UI with no behaviour behind them; the backend design gives each one a real effect
(see [API inventory](../architecture/05-api-inventory.md)).

## 6. Duplicated concepts (resolved in the domain model)

Legacy `ops.quotes` vs versioned quotations; `ops.bookings` vs real-estate reservations; three call stores
(business calls, real-estate dispositions, voice studio calls); real-estate rules vs automation workflows;
catalogue vs price items; three integration screens; settings audit vs platform activity vs quote events; owners
list vs member directory vs real-estate agents. See [domain model §6](../architecture/01-domain-model.md#6-conflicts-resolved).

## 7. Security and data observations (to fix in the backend, not the prototype)

| Observation | Backend design response |
| --- | --- |
| Portal and visit tokens are stored and compared in plain text and never expire by policy | Hashed `share_links` with expiry, revocation and view tracking |
| Role checks are client-side strings, inconsistent names (`Agent`, `Member`, `Sales executive`) | Permission catalogue enforced by guards; UI only hides controls |
| Tenant scoping is advisory (`scoped()` checks a matching org string) | Session-derived tenant + RLS |
| Uploaded files are read in the browser; logos stored as data URLs inside templates | Object storage, size/type allow-lists, virus scan, files table |
| `window.confirm` for destructive settings actions | Server-side confirmation semantics and audit; UI keeps its dialogs |
| Data persisted only in one browser; clearing storage loses everything | PostgreSQL with backups and PITR |
| CSV export already guards against formula injection | Keep the same rule in server exports |

## 8. Reuse assessment for the backend phase

| Reuse directly | Reuse as specification | Replace |
| --- | --- | --- |
| Pricing (`quote-pricing.ts`), draft issue checks, matching score, phone normalisation, CSV parser, recurrence | Service interfaces and transitions in `business/model.ts`, `real-estate/model.ts`; seed data for development; industry templates and packs; Playwright journeys | Zustand persistence for server data, mock services, demo role, simulated sends, local tokens |
