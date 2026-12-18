# Phase 1 · Product and domain analysis

> **Revalidated 18 Dec 2026.** This document is part of the baseline. Items changed by the revalidation are marked inline with their register id; see the [corrections register](12-corrections-register.md) and [database audit](09-database-audit.md). Where this page and the audit disagree, the audit wins.

Status: **Designed · awaiting approval** (see [decisions](README.md#decisions-that-need-your-approval)).
Source of truth: the [Phase 0 audit](../audit/00-repository-audit.md) and the [UI inventory](../audit/01-ui-inventory.md).

## 1. What the redesigned UI actually models today

The prototype stores everything in one browser store (`src/crm.ts`, Zustand + `localStorage`). Its implicit model is:

```
Organisation (only a string: Workspace.org)
 └── Workspace  = one business-type instance ("Change business type" switcher, 6 seeded)
      ├── industry template  (templates registry, 15 entries) + sub-industry (industry packs, 11 entries)
      ├── stages[], fields[], modules[]            ← per-workspace configuration
      ├── leads[]  (lead == deal == customer record; activity embedded)
      ├── extra.ops       generic string-bag collections: contacts, companies, tasks, catalog, quotes(legacy),
      │                   bookings, payments, marketing, inbox, integrations
      ├── extra.business  quotes(+versions/events), prices, templates, qualifications, calls, campaigns,
      │                   projects, questions, subIndustry, quoteDefaults, approvalRules
      ├── extra.realEstate projects, units, captures, requirements, shortlists, visits, reservations, agents,
      │                   assignment, rules, executions, connectors, calls, weights
      ├── extra.settings  brand, locale, nav aliases, widgets, field order/visibility, custom objects, templates,
      │                   member directory, teams, permission matrix, integrations, plan, audit
      └── extra.*         studio data (research, workflows, agents, knowledge, voice, copilot), owner assistant,
                          security policy, commercial terms, favourites, recent, saved lead views
Platform (separate localStorage key): tenant plan/status, entitlements, support requests, maintenance flag
```

Three facts drive the design:

1. **The UI already treats a tenant as owning several business types.** The header switcher is labelled
   *Business type*, Administration groups workspaces by organisation, and Platform administration lists
   organisations with their workspace count. The backend must make this explicit; it is not a new concept.
2. **Owners, agents and members are only names.** `owners` is a hard-coded array; the member directory in
   settings is separate and unused by assignment. The backend must unify them into memberships.
3. **The same business concept exists two or three times** because features were added in layers
   (legacy `ops.quotes` vs `business.quotes`; `ops.bookings` vs real-estate reservations; three call stores;
   real-estate rules vs the workflow studio). The schema unifies each one (§6).

## 2. Tenant hierarchy

```mermaid
flowchart TD
  P[Platform · Caliberont] --> R[Partner / reseller · optional]
  P --> T[Tenant · client organisation]
  R --> T
  T --> BU1[Business unit · Residential Interiors<br/>business type = Interiors]
  T --> BU2[Business unit · ABC Realty<br/>business type = Real estate]
  T --> BR[Branches · Hyderabad, Pune]
  T --> D[Departments → Teams]
  T --> M[Memberships · employees]
  BU1 -. many-to-many .- BR
  M -->|role assignment scoped to tenant / business unit / branch| BU1
  BU1 --> REC[Leads, quotes, calls, tasks, bookings ...]
```

| Concept | Definition | In today's UI |
| --- | --- | --- |
| Platform | Caliberont operators. Plans, industry catalogue, support, tenant lifecycle. | Platform administration (`#platform`) |
| Partner | Agency or reseller that onboards and supports several tenants. | Not present. Reserved: `tenants.partner_id`. |
| Tenant | The subscribing organisation. Billing, users, policies, cross-business reporting. | `Workspace.org`, Administration, Subscription |
| Business type | A platform catalogue entry: terminology, default pipeline, fields, modules, qualification questions, quotation presets. | `templates` + `industryPacks` (+ sub-industry) |
| Business unit | The tenant's operating instance of one business type, with its own brand, pipeline, fields, modules, numbering and records. | A "workspace" in the code |
| Branch | Physical location. Optional filter and access scope. | Not present. Reserved for access and reporting. |
| Department / team | Grouping of members for workload and reporting. | Administration → Teams |
| Membership | A user's employment in one tenant. | Member directory + the `owners` names |

**Decision D1 (recommended):** business type attaches to the **business unit**, not the tenant. A tenant
enables business types by creating business units, and two units may share a type (two interior brands).
The tenant's set of business types is therefore *derived*: `select distinct industry_template_id from business_units`.
This matches the switcher exactly and keeps tenant-level settings (billing, users, policy) separate from
operating configuration.

## 3. Users, access and permissions

```mermaid
flowchart LR
  U[User · global identity] --> MB[Membership · per tenant]
  MB --> RA[Role assignment]
  RA --> RO[Role · per tenant, seeded from system roles]
  RO --> RP[Role permissions · key + scope]
  RA -. optional scope .-> BU[Business unit]
  RA -. optional scope .-> BR[Branch]
  MB --> TM[Team membership]
  MB --> AP[Agent profile · languages, locations, hours, capacity, commission]
```

- A **user** can belong to several tenants (agency staff, consultants). A session carries the active tenant.
- **Roles** are per tenant, seeded from the system set the UI already uses: Owner, Admin, Manager, Executive,
  Viewer. The permission matrix screen edits `role_permissions`.
- **Scope** of a permission: `own` (records I own), `team`, `business_unit`, `tenant`. Example: an Executive
  has `leads.read@own`, a Manager `leads.read@business_unit`.
- **Role assignment** may be tenant-wide (business_unit_id null) or limited to one business unit and/or branch.
  This gives tenant-wide users, business-type-specific users, branch users and cross-business reporting
  (`reports.read@tenant`).
- **Platform staff** (Super Admin in the UI) are a separate list, never a tenant role, and act on tenants
  through audited platform endpoints.
- Today's checks are spread across components (`role==='Viewer'`, `canApprove`, `canAdmin`). They become one
  permission catalogue (see [API inventory](05-api-inventory.md#permission-catalogue)).

## 4. Core entities (shared by every business type)

| Entity | Purpose | Replaces in prototype |
| --- | --- | --- |
| Contact | A person the business sells to. Owned by a business unit; linked across units by `party_id`. | `leads[].name/email/phone`, `ops.contacts` |
| Account | A company or institution. | `lead.company`, `ops.companies` |
| Lead | An enquiry/opportunity moving through a pipeline. Holds value, owner, scores, stage, custom fields. | `leads[]` (and the "deals" board) |
| Activity | Timeline entry: note, call, email, follow-up, stage change, document, system. | `lead.activity[]` strings |
| Pipeline / stage | Configurable per business unit, with stage category (open/won/lost/on hold). | `stages[]` |
| Field definition | Custom fields per entity, type, options, required, order, visibility. | `fields[]`, `settings.hiddenFields/fieldOrder` |
| Qualification | Answers to the business unit's question set, status, evidence, next step. | `business.qualifications`, `questions` |
| Task / appointment | Follow-ups, appointments, site visits on the calendar, recurring tasks, reminders. | `ops.tasks` (also the calendar) |
| Call | AI or human call with transcript, outcome, disposition, callback. | `business.calls`, `realEstate.calls`, studio voice calls |
| Call campaign | Batch calling plan with consent gate, retry, handover. | `business.campaigns` |
| Conversation / message | Omnichannel inbox thread and messages, internal notes. | `ops.inbox`, `realEstate.captures[].messages` |
| Consent | Channel consent and opt-out evidence per contact. | `captures[].consent/optOut`, call consent checkboxes |
| Catalogue item / price item | What is sold, with reviewed, versioned prices and approval. | `ops.catalog`, `business.prices` |
| Quotation | Versioned document with packages, approvals, delivery, customer response. | `business.quotes` (+ legacy `ops.quotes`) |
| Document template | Versioned quotation layout and branding. | `business.templates`, quote defaults |
| Booking / payment | Reservations, admissions, orders with instalments and payments. | `ops.bookings/payments`, real-estate reservations |
| Project | Operational handover from an accepted quotation. | `business.projects` |
| Marketing campaign | Spend and reported funnel per source. | `ops.marketing` |
| Integration connection | Connector configuration, mapping, test history, inbound events. | `ops.integrations`, `realEstate.connectors`, settings integrations |
| Automation | Response rules and graph workflows with runs and step traces. | `realEstate.rules/executions`, studio workflows |
| Knowledge source | Business documents and FAQs with access levels. | studio knowledge, business memory |
| Assistant thread / action proposal | Copilot and owner WhatsApp assistant conversations and human-approved actions. | studio copilot, `ownerChat` |
| AI agent config | Agent studio configuration and test history. | studio agents, voice config |
| Research job | Public-source extraction tasks and imported results. | studio research |
| File | Object-storage metadata for every upload. | filenames only |
| Notification, audit entry | Bell notifications and the immutable audit trail. | `notifications`, `settings.audit` |

## 5. Industry-specific entities and configuration

| Business type | Industry-specific behaviour found in the UI | Data placement |
| --- | --- | --- |
| Real estate | Property projects, units/plots with status and price history, buyer requirements, matching weights, shortlists, site visits with customer booking link, reservations → booking → closure, agents/channel partners, routing strategy, journey rules, lead attribution (campaign, ad set, ad, UTM) | **Dedicated domain tables** (`property_*`, `site_visits`, `lead_property_requirements`) plus bookings with `kind = property_reservation` |
| Interiors, events, security, creative, services | Packages, optional items, materials/labour, warranty, handover to a project | Shared quotation + project tables; terminology from the business type |
| Healthcare | Appointments, departments as sub-industry, administrative-only qualification, no marketing module | Shared tables; module set and field definitions; sensitive-data flag on the business unit |
| Education | Enquiry → counselling → admission, fee proposals | Shared tables; booking `kind = admission` |
| Loans / finance | Documents pending, lender submission, administrative-only scope | Shared tables; field definitions; document attachments |
| All | Terminology (lead/deal/catalogue/booking/appointment names), stage list, custom fields, modules, KPI labels, qualification questions, quotation preset, handover label | **Configuration tables** seeded from the business type, then owned by the business unit |

**Rule for where data goes (D4):**

1. **Relational columns** for anything that is filtered, joined, aggregated, constrained or permission-checked:
   owner, stage, value, dates, status, foreign keys, consent, money.
2. **Configuration tables** for what an administrator changes through settings: pipelines, stages, field
   definitions, question sets, modules, roles, templates.
3. **JSONB** only for genuinely variable data: custom field values (`custom_fields`, validated against
   `field_definitions`, GIN-indexed), immutable document snapshots (quote versions, workflow versions),
   provider payloads, UI layout blobs (widgets, navigation aliases), audit diffs.
4. **Dedicated domain tables** when a business type has its own lifecycle and reporting (real estate now;
   future candidates: education admissions, clinic appointments with practitioners).

## 6. Conflicts resolved

| Conflict found in the prototype | Resolution |
| --- | --- |
| "Workspace" means business type, but also holds tenant-wide things (members, plan, audit) | Split: tenant-level tables (memberships, subscription, policy, audit) vs business-unit-level tables. Administration reads the tenant; settings read the business unit. |
| Lead, deal and customer are one record | Keep one **lead** record for the pipeline (the UI's board and list are views of it). Customer identity moves to **contact/account**. Lead APIs still accept name/email/phone/company and upsert the contact, so forms do not change. |
| Legacy `ops.quotes` and versioned `business.quotes` | One `quotes` + immutable `quote_versions`. Migration maps legacy rows to version 1 drafts (as the prototype already does). |
| `ops.bookings` vs real-estate reservations | One `bookings` table (`kind`), `payment_schedule_items`, `payments`. A reservation is a booking with `hold_expires_at` and a `property_unit_id`. |
| Three call stores | One `calls` + `call_transcript_segments`. Source (`ai_agent`, `human`, `simulated`) is a column. |
| Real-estate rules vs workflow studio | Both stored as automation definitions executed by one engine. Rules keep their simple form (`automation_rules`); graphs use `workflows` + immutable versions. Runs share `automation_runs`. |
| Catalogue vs price book | `catalog_items` (what is sold) + `price_items` (versioned, approved prices, optional catalogue link). |
| Three integration screens (marketing, administration, real estate) | One `integration_connections` table per tenant/business unit; each screen filters it. |
| Settings audit vs platform activity vs quote events | One append-only `audit_log`; domain timelines (`quote_events`, `activities`) stay for user-facing history. |
| Role names differ between checks (`Agent`, `Member`, `Sales executive`) | Collapse into the permission catalogue; UI checks call `can(permission)`. |
| Calendar = tasks collection | One `tasks` table with `type` (task, follow_up, appointment, site_visit link). |

## 7. Module dependency map

```mermaid
flowchart BT
  platform --> identity
  identity --> access
  access --> org[org-structure]
  org --> config[configuration]
  config --> crm
  crm --> qualification
  crm --> scheduling
  crm --> communications
  crm --> calling
  crm --> catalog
  catalog --> quotations
  quotations --> commerce
  quotations --> operations
  crm --> realestate[real-estate]
  realestate --> quotations
  realestate --> commerce
  crm --> marketing
  marketing --> integrations
  communications --> automation
  scheduling --> automation
  crm --> intelligence
  knowledge --> assistant
  crm --> assistant
  files -.-> crm
  audit -.-> crm
  notifications -.-> scheduling
  analytics -.reads.-> crm
```

Arrows point from a module to the modules it depends on being present. Cross-cutting modules (files, audit,
notifications, outbox, usage metering) are used by every domain module and depend only on `access`.

## 8. Cross-module relationships that drive transactions

| Trigger (UI action) | Records changed in one transaction | Asynchronous follow-up (outbox) |
| --- | --- | --- |
| Create lead (form, CSV import, capture, research import) | contact (upsert), lead, activity, attribution, consent, assignment history | automation evaluation, notification to owner, duplicate check, usage |
| Move stage (stage dialog, board drag, call page) | lead stage, stage history, activity, next action | automation (`lead.stage_changed`), dashboard cache invalidation |
| Save qualification | qualification, lead stage (if configured), activity, callback task | automation |
| End call / save disposition | call, transcript, activity, callback task | summary request to AI service (later), usage |
| Save quotation draft | quote, new version, lines, activity, number sequence | none |
| Submit / approve / reject quotation | quote state, approval, event | owner notification |
| Simulate delivery | quote state, share link, event | message dispatch (later: WhatsApp/email) |
| Customer accepts on portal | quote state, response, event, activity | notification, automation |
| Operational handover | project, tasks (delivery, payment reminder), quote link, event, activity | reminders |
| Reserve unit / book / close / pay | booking, unit status + history, payment, lead stage, activity | notifications, reminders |
| Confirm site visit (public link) | visit, slot, task, lead stage, activity | reminder rule |
| Approve assistant/copilot action | proposal status, created task/quote, activity | none |

These boundaries are the transaction units in the [backend design](04-backend-architecture.md#7-transactions).
