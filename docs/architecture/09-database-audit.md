# Database architecture audit (revalidation)

Inputs actually opened: the CRM plan ([design](02-database-design.md), dictionary parts
[1](03-data-dictionary.md) [2](03b-data-dictionary-crm.md) [3](03c-data-dictionary-revenue.md) [4](03d-data-dictionary-platform-services.md)),
voice-ai's implemented schema (`voice-ai/packages/db/src/schema.ts`, migrations `0000_init.sql`, `0001_rls.sql`) and its
designed schema (`voice-ai/docs/database-design.md`), the `crm` SQLite schema (`crm/server/src/db.js`, `migrate.js`)
as a reference, and every Cal-Ria-M screen's source. Finding ids C-xx: [corrections register](12-corrections-register.md).

**Baseline after this audit** (assuming D14 = one platform backend): **139 tables** in one PostgreSQL 17 `public` schema —
6 already implemented in voice-ai, 42 designed by voice-ai and adopted, 91 CRM tables (counted table by table in §2).

## 1. Table-by-table audit

Verdicts: **Keep** (validated as designed) · **Keep+fix** (columns or constraints corrected; fix listed) ·
**Implemented** (exists in voice-ai; extension listed) · **Adopt** (voice-ai designed table replaces the CRM one) ·
**Drop** · **Defer** (no UI yet; created with the feature) · **New**.
"Column audit" states what was checked against the UI: every form field, filter, column, detail value and rule.
Columns not mentioned were checked and kept as specified in the dictionary.

### 1.1 Platform and identity

| Table | Verdict | Required by (UI / rule) | Column audit |
| --- | --- | --- | --- |
| orgs *(was tenants)* | Implemented + extend | Platform → Organisations, onboarding, every request | Has id, name, slug, timezone, settings, timestamps. **Add:** `legal_name`, `company_type` (check), `status` (trial/active/suspended/closed — Platform status select), `country_code`, `default_locale`, `currency`, `gstin`, `data_region`, `closed_at`. `settings jsonb` kept for small org-level preferences only |
| users | Implemented + extend | Sign-in, profile, appearance | Has email citext unique, name, password_hash (scrypt), status, token_version, last_login_at. **Add:** `phone_e164` (unique partial), `email_verified_at`, `preferences jsonb` (theme, appearance, notification switches — C-21). `password_hash` stays NOT NULL: invited people are in `invitations`, not users (C-10) |
| user_sessions | **Drop** (C-11) | — | Token version + Redis denylist already provide sign-out-everywhere |
| auth_tokens | Keep | Forgot/reset password, email verification | Purpose list reduced to `verify_email`, `reset_password`; invitations moved to their own table |
| invitations | **New** (C-10) | Administration → Invite, Revoke | `org_id, email citext, name, role_id, team_id, business_unit_ids uuid[], token_hash unique, invited_by, expires_at, accepted_at, revoked_at`; partial unique `(org_id, email) where accepted_at is null and revoked_at is null` |
| platform_staff | Keep | Super Admin / Platform administration | — |
| plans, features, plan_entitlements | Keep | Platform → Plans, Entitlements; Subscription limits | `features.default_enabled bool` **added**: the Entitlements screen switches features platform-wide, not per org |
| org_subscriptions *(was tenant_subscriptions)* | Keep | Subscription and usage form | All 9 form fields mapped (plan, category, trial days, monthly, onboarding fee, discount, referral) |
| tenant_entitlement_overrides | **Defer** (C-12) | No per-org entitlement screen | — |
| support_requests, platform_settings | Keep | Platform → Support, Preferences | — |
| partners | **Defer** (C-12) | No agency screen | `orgs.partner_id` added when created |
| service_clients | **Drop** (C-12) | — | voice-ai uses a service token (env secret) for API→voice and per-call tokens for voice→API; tenant API keys use `api_keys` |
| permissions, role_permissions, role_assignments | **Drop** (C-09) | — | Replaced by `roles.permissions` + `membership_business_units` |
| api_keys | Adopt (voice-ai) | Integrations (custom webhook, n8n) | `org_id, name, hash, prefix, scopes, last_used_at, revoked_at` |
| industry_templates (+ segments, stages, fields, questions) | Keep | Switcher subtitles, Industry tab, onboarding, Platform → Templates, qualification defaults | Verified against all 15 templates and 11 packs in `src/crm.ts` and `src/business/industry.ts`: terminology, stages, fields, modules, KPI labels, segments, segment questions, handover label all have columns. **Add** `default_lead_sources text[]` (sources differ: real estate capture list vs general) |
| document_template_presets | **Drop → code constant** (C-12) | Quote template gallery | Static, shipped with the app (`quote-templates.ts`); referenced by key |

### 1.2 Organisation and access

| Table | Verdict | Required by | Column audit |
| --- | --- | --- | --- |
| org_policies *(was tenant_policies)* | Keep | Security and data form (7 fields) | All 7 mapped; `approval_limit_paise` semantics open (C-17) |
| business_units | Keep+fix | Switcher, Workspace settings, onboarding | **Add** `slug`; `org_id` FK. Display name, timezone, locale, logo, contact, sensitive flag verified |
| branches, business_unit_branches | Keep (provision, C-24) | Brief requirement; no screen | Created in the foundation so `branch_id` columns can exist; no API yet |
| departments | **Drop** (C-12) | Teams form has a free-text Department | `teams.department text` |
| teams | Implemented + extend | Administration → Teams | **Add** `department text`, `business_unit_id` (nullable) |
| team_members | **Drop** (C-12) | One team per member in the UI | `memberships.team_id` (implemented) |
| memberships | Implemented + extend | Members table, owners everywhere | PK `(org_id, user_id)`, role_id, team_id, status. **Add** `all_business_units bool default true`, `job_title`, `employee_code`, `phone_e164`, `invited_by`, `joined_at`. Status check extended with `removed` |
| membership_business_units | **New** (C-09) | Business-type-specific users | PK `(org_id, user_id, business_unit_id)`; used only when `all_business_units = false` |
| roles | Implemented + extend | Permission matrix, demo role | `permissions {module: none/view/edit/manage}`, `data_scope own/team/all`; CRM modules added (C-28) |
| agent_profiles | Keep+fix | Agents & team, routing | FK `(org_id, user_id) → memberships`; `channel_partner_id` replaced by `partner_name text` (C-12) |
| channel_partners | **Defer** (C-12) | Free text in the UI | — |

### 1.3 Configuration

| Table | Verdict | Required by | Column audit |
| --- | --- | --- | --- |
| business_unit_modules | Keep | Navigation tab (module switch + alias), shell menus | Verified against the module registry and `parentModule` mapping in `src/shell.tsx` |
| business_unit_settings | Keep | Regional, widgets, notifications defaults, quote defaults, approval rules, assignment strategy, matching weights | One row per key, schema per key; all 8 keys traced to a form |
| pipelines | Keep | Pipelines tab, board | One pipeline per unit in the UI today; table kept because pipelines per lead type are a stated requirement; `unique (org_id, id, ...)` for composite FK |
| pipeline_stages | Keep+fix | Stage strip, board, stage dialog, overview funnel | **Add** `unique (org_id, pipeline_id, id)` (target of C-06). `category` needed: UI treats the last stage as won and `/lost/i` as lost |
| field_definitions | Keep+fix | Data model tab, lead/contact/intake forms | `entity_type` values: lead, contact (stored on `contact_business_units`), account, task, booking, property_unit |
| custom_object_definitions | Keep | Data model → custom objects | UI only defines name + related record |
| qualification_question_sets, qualification_questions | Keep | Configure questions, qualification form, requirements panel | Required flag (`*` prefix) and order verified |
| message_templates | Keep | Communications tab, inbox templates, response rules | Channel list matches Communications select (Email, WhatsApp, SMS, Website chat) |
| number_sequences | Keep | Quote, booking, receipt numbers | — |
| saved_views | Keep+fix | Leads "Save view", quotation saved view | Owner column renamed `user_id` (memberships key) |
| record_favourites | Keep | Favourite star, profile favourites | Polymorphic (C-26) |

### 1.4 CRM core

| Table | Verdict | Required by | Column audit |
| --- | --- | --- | --- |
| parties | **Drop** (C-05) | — | — |
| contacts | **Adopt + fix** (C-05) | Lead form name/email/phone, Customers, dialling, suppression | Org-wide: `full_name, email, phone_e164 (unique per org), phone_key, alternate_phone, preferred_language, verification_status, verified_at, verified_by, dnd_status, dnd_checked_at, consent_basis, consent_at (voice-ai), external_ref, merged_into_id`. **Removed** from contacts: owner, tags, custom fields, notes, account (moved to the link table) |
| contact_business_units | **New** (C-05) | Customers → People per business type | PK `(org_id, contact_id, business_unit_id)`; `account_id`, `owner_user_id`, `relation`, `job_title`, `tags`, `custom_fields`, `notes`, `status`, A V S |
| accounts | Keep | Customers → Companies | Unit-owned; columns match the Companies form (sector, city, owner, status, website, notes) |
| lead_sources | Keep | Source select, filters, capture | — |
| leads | Keep+fix | Leads table/board/list, lead page, overview, calls queue | Composite FKs (C-06); `contact_id` FK `(org_id, contact_id, business_unit_id) → contact_business_units` so a lead can only point at a contact its unit holds; `owner_user_id`. "Verification" column = `contacts.verification_status` (derived through the join, not duplicated). Removed `number` (no screen shows a lead number) |
| lead_stage_history | Keep | Stage dialog outcome + next action | Both NOT NULL as in the dialog |
| lead_assignment_history | Keep | Assignment history (real estate) | — |
| lead_attribution | Keep | Property lead inbox columns (campaign, ad set, ad, UTM, project interest), first response | `responded` flag of the prototype is **derived** (an inbound message exists) |
| activities | Keep | Timeline and filters, recent activity | Types cover every timeline filter chip and kind tag |
| contact_consents | Keep | Consent checkboxes (call desk, campaigns, capture), opt-out | Works with suppression (below) |
| suppression_entries, dnd_scrubs | **Adopt** (C-13) | "Record opt-out", do-not-contact outcome, campaigns | — |
| verification_checks | Keep | Run contact checks, overrides with reason | — |
| duplicate_reviews | Keep+fix | Preview/confirm merge | `business_unit_id` nullable (contacts are org-wide) |
| imports *(merged)* | Keep+fix (C-23) | Leads CSV, price CSV, unit CSV, contact lists | One table, `entity_type` |
| export_jobs | Keep | Large exports only | — |

### 1.5 Qualification, scheduling

| Table | Verdict | Required by | Column audit |
| --- | --- | --- | --- |
| lead_qualifications | Keep | Qualification form, requirements panel, queue tabs | Status values match the 4 results; required-answer rule enforced in service |
| tasks | Keep+fix | Tasks, calendar, follow-ups, callbacks, handover, visit tasks, copilot/assistant actions | `owner_user_id`; `call_id` references voice-ai `calls` |
| task_reminders | Keep | Reminder select | — |

### 1.6 Calling (voice-ai designed tables, adopted — C-02, C-18)

| Table | Verdict | Required by (Cal-Ria-M) | Column audit |
| --- | --- | --- | --- |
| calls | Adopt + extend | Calls overview/desk/today/history, call page, lead timeline | **Add** `business_unit_id`, `lead_id` (nullable), `requested_language`, `handled_by_user_id`. Cal-Ria-M values map: Connected → `completed`; Missed → `no_answer`; Callback requested → outcome `callback`; "Simulated" → `engine = 'simulated'` + `is_test`. Summary/requirements/objections → `call_analysis` + `call_extracted_fields`. Disposition notes → `call_notes`. Callback date → task linked by `call_id` (not a column) |
| call_events, call_utterances, call_turn_metrics, call_analysis, call_extracted_fields, call_transfers, call_notes, recordings, call_daily_stats | Adopt | Transcript replay, AI summary, take-over/handover, notes, KPIs | Utterance `t_start_ms` replaces the prototype's transcript `offset` |
| campaigns | Adopt + extend | Calls → Campaigns | **Add** `business_unit_id`, `agent_overrides jsonb` (C-15). Prototype `retry`, `schedule`, `language`, `agent` map to existing columns |
| campaign_contacts | Adopt + extend | Lead selection, consent gate, "Run next queued call" | **Add** `lead_id`; `excluded_reason = 'no_consent'` covers the prototype's consent subset |
| contact_lists, contact_list_members | Adopt | Telecalling imports (voice-ai screens) | Not used by Cal-Ria-M screens; kept for the telecalling product |
| agents, agent_versions, agent_test_sessions | Adopt + extend | Voice studio, campaign voice agent | **Add** `business_unit_id`; direction question C-16 |
| voice_profiles, voice_profile_versions, pronunciation_dictionaries, voice_test_runs, voice_catalogue, benchmark_runs | Adopt | Voice studio "Voice" select, previews | — |
| phone_numbers, inbound_lines, instant_rules | Adopt | Inbound/outbound toggles, real calling (future screens) | Needed before any real call; no Cal-Ria-M screen yet |
| outcomes, tools, tool_credentials | Adopt | Call outcomes, agent tools | — |
| call_campaigns, call_campaign_members, voice_agents, call_transcript_segments, call_handover_requests (CRM plan) | **Drop** (C-02) | — | Superseded by the adopted tables |

### 1.7 Communications

| Table | Verdict | Required by | Column audit |
| --- | --- | --- | --- |
| conversations | Keep | Inbox list, filters, assignment, tags, resolve | Unique open thread per contact + channel + unit matches "reuse existing conversation" |
| messages | Keep | Replies, internal notes, attachments, WhatsApp log | Status includes `simulated` for demo tenants only |
| conversation_reads | Keep | Unread dots | — |

### 1.8 Catalogue, quotations, commerce, operations

| Table | Verdict | Required by | Column audit |
| --- | --- | --- | --- |
| catalog_items | Keep | Catalogue page | Form fields (name, related, category, price, status, attributes) mapped; "related CRM record" on a catalogue item is a prototype artefact of the generic editor — **not stored** |
| price_items, price_item_versions | Keep | Price books, "Add from price list", below-cost warning | Margin derived |
| document_templates, document_template_versions | Keep | Templates designer, composer template drawer | Logo stored as `files` id (prototype keeps a data URL) |
| quotes | Keep | Register, viewer, lead page | Denormalised `title`, `total_paise`, `state` (C-25) |
| quote_versions | Keep | Every saved version, compare versions | Immutable; totals computed server-side with the shared pricing code |
| quote_lines | **Drop** (C-12) | No screen reports on line items | Lines live in the version snapshot |
| quote_events | Keep | Activity and versions drawer, approval history | Also serves as the approval record |
| quote_approvals | **Drop** (C-12) | Queue = `quotes.state = 'pending_approval'` | Decision note in `quote_events.note` |
| quote_responses | Keep | Portal accept/decline/revise | Legal evidence (package, IP, time) |
| share_links | Keep | Portal and visit links, "viewed" | Hashed token |
| bookings, payment_schedule_items, payments | Keep | Bookings, Payments, Reservations, receipts | Generic booking form's "Related CRM record" → `lead_id`; `paid_paise ≤ total_paise` check added |
| projects | Keep | Delivery/Operations, handover | — |

### 1.9 Real estate

| Table | Verdict | Required by | Column audit |
| --- | --- | --- | --- |
| property_projects | Keep | Inventory, project page, editor (12 fields) | All 12 editor fields mapped |
| property_units | Keep | Unit drawer (14 fields), CSV import, matrix/plot layout | All mapped; uniqueness rule matches the editor check |
| property_unit_events | Keep | Availability and pricing history | — |
| lead_property_requirements | Keep | Find properties form (13 fields) | All mapped |
| property_shortlists | Keep | Shortlist / compare | — |
| site_visits, site_visit_slots | Keep | Visits, visit portal | Agent hours + no double booking |

### 1.10 Marketing, integrations, automation, intelligence, knowledge, assistant

| Table | Verdict | Required by | Column audit |
| --- | --- | --- | --- |
| marketing_campaigns | Keep | Marketing campaigns, analytics | Reported funnel checks kept |
| integration_connections | Keep+fix (C-13) | Three integration screens | `secret_ref` replaced by `credential_ciphertext`, `credential_key_id`, `credential_last4` |
| integration_runs, inbound_events | Keep | Test history, webhook idempotency | — |
| webhook_endpoints, webhook_deliveries | Adopt (C-13) | Custom webhooks / n8n connectors | — |
| automation_rules | Keep+fix | Property rules | Each rule is backed by a system workflow (voice-ai `instant_rules` pattern) |
| workflows, workflow_versions, workflow_runs, workflow_run_steps | Adopt (renamed from automation_runs/steps) | Automation studio, rule executions | **Add** `business_unit_id`; `workflow_runs.rule_id`, `skip_reason`, `delay_seconds` for the rule history columns |
| research_jobs, research_results | Keep | Research studio | — |
| knowledge_bases, knowledge_sources, knowledge_chunks | Adopt (renamed from collections) | Knowledge base, business memory | **Add** `business_unit_id`, `access` (all_agents/support_only/private); chunks created in the AI phase |
| assistant_agents, assistant_agent_runs *(renamed from ai_agents)* | Keep+fix (C-14) | Agent studio | — |
| assistant_threads, assistant_messages, action_proposals, owner_assistant_accounts | Keep | Copilot, owner assistant | — |

### 1.11 Files and infrastructure

| Table | Verdict | Required by | Column audit |
| --- | --- | --- | --- |
| files, file_attachments | Keep | Every upload | Storage key `org/{org_id}/{purpose}/{id}` (voice-ai prefix) |
| notifications | Keep | Bell | — |
| usage_events | Adopt + merge | Subscription usage, billing | voice-ai kinds + CRM metrics (quotation versions, WhatsApp messages, documents processed, storage) |
| audit_log | Implemented + extend | Audit log, system activity | **Add** `business_unit_id`, `actor_type`, `user_agent`; FK rule C-08 |
| outbox_events, idempotency_keys | Keep | Events, safe retries | voice-ai plan uses the same outbox |

## 2. Counts

Counted from the tables marked Keep / Keep+fix / Implemented / Adopt / New above:

| Group | Tables |
| --- | --- |
| Platform and identity | 17 |
| Organisation and access | 9 |
| Configuration | 12 |
| CRM core | 16 |
| Qualification and scheduling | 3 |
| Calling (voice-ai) | 29 |
| Communications | 3 |
| Catalogue, quotations, commerce, operations | 14 |
| Real estate | 7 |
| Marketing, integrations, automation, research, knowledge, assistant | 22 |
| Files and infrastructure | 7 |
| **Total** | **139** (6 implemented · 42 adopted from voice-ai's design · 91 CRM) |

Removed from the CRM plan: 14 dropped or deferred (parties, user_sessions, permissions, role_permissions,
role_assignments, departments, team_members, partners, channel_partners, tenant_entitlement_overrides, service_clients,
document_template_presets, quote_lines, quote_approvals) and 9 replaced by voice-ai tables (calls,
call_transcript_segments, call_campaigns, call_campaign_members, voice_agents, call_handover_requests,
knowledge_collections, automation_runs, automation_run_steps); import_jobs merged into imports. Added: invitations,
membership_business_units, contact_business_units. The larger total versus the 121-table plan comes from adopting the
complete telecalling domain (state machine, utterances, metrics, voice profiles, numbers) that the CRM plan had
under-modelled as 6 tables.

## 3. Relationship audit

Delete rules: **R** = `ON DELETE RESTRICT` (default for business records, which are soft-deleted), **C** = `CASCADE`
(composition: child has no meaning without parent and parent is only hard-deleted by purge jobs),
**N** = `SET NULL (column)` (optional reference; column-list form keeps `org_id`). Every FK inside the tenant schema is
composite with `org_id`, so a row can never reference another org's row; unit-scoped children also carry
`business_unit_id` in the FK where marked ‡.

| Parent → child | Cardinality | FK (nullability) | Delete | Notes |
| --- | --- | --- | --- | --- |
| orgs → every tenant table | 1:N | `org_id` (NOT NULL) | R | Org removal only via audited purge job (C-08) |
| users ↔ orgs via memberships | N:M | `memberships(org_id, user_id)` | users R, orgs R | A user belongs to many orgs |
| roles → memberships | 1:N | `role_id` (NOT NULL) | R | Cannot delete a role in use |
| teams → memberships | 1:N | `team_id` (NULL) | N | |
| memberships → membership_business_units | 1:N | ‡ | C | Only when `all_business_units = false` |
| industry_templates → business_units | 1:N | `industry_template_id` (NOT NULL) | R | Template versions retired, never deleted |
| orgs → business_units | 1:N | | R | An org's business types are derived from its units |
| business_units ↔ branches | N:M | `business_unit_branches` | C | Provision |
| business_units → pipelines → pipeline_stages | 1:N:N | ‡ | stages C from pipeline | |
| pipeline_stages → leads | 1:N | `(org_id, pipeline_id, stage_id)` (NOT NULL) | R | Stage removal moves leads first |
| contacts ↔ business_units | N:M | `contact_business_units` | contact R | Contact must be linked before a unit's lead can reference it |
| contact_business_units → leads | 1:N | `(org_id, contact_id, business_unit_id)` (NOT NULL) | R | Was an unchecked 1:N in the plan |
| accounts → contact_business_units, leads | 1:N | `account_id` (NULL) ‡ | N | |
| memberships → leads (owner) | 1:N | `owner_user_id` (NULL) | N | Unassigned allowed |
| lead_sources / marketing_campaigns → leads | 1:N | (NULL) ‡ | N | |
| leads → lead_stage_history, lead_assignment_history, activities, lead_qualifications (1:1), lead_attribution (1:1), lead_property_requirements (1:1) | 1:N / 1:1 | `lead_id` (NOT NULL) | C | Lead is soft-deleted, so cascade only runs in purge |
| leads → tasks, quotes, bookings, calls, site_visits, conversations | 1:N | `lead_id` (NULL) | N | History survives lead purge |
| contacts → contact_consents, suppression (by phone), calls, conversations, campaign_contacts | 1:N | `contact_id` | R (consents C) | |
| campaigns → campaign_contacts → calls | 1:N:N | | members C, calls R | |
| agents → agent_versions → calls / campaigns | 1:N:N | `agent_version_id` | R | Versions immutable |
| calls → call_events, utterances, turn metrics, analysis (1:1), extracted fields, transfers, notes, recordings | 1:N | `call_id` | C | Retention purge |
| conversations → messages, conversation_reads | 1:N | | C | |
| workflows → workflow_versions → workflow_runs → workflow_run_steps | 1:N:N:N | | versions R, runs C | |
| automation_rules → workflows (system) | 1:1 | `workflow_id` (NOT NULL) | R | |
| catalog_items → price_items → price_item_versions | 1:N:N | `catalog_item_id` (NULL) | N / C | |
| document_templates → document_template_versions | 1:N | | C | |
| quotes → quote_versions, quote_events, quote_responses, share_links | 1:N | | C (versions R) | Versions never deleted while the quote exists |
| quotes → projects | 1:0..1 | `projects.quote_id` unique | R | |
| quotes → bookings | 1:N | `quote_id` (NULL) | R | |
| bookings → payment_schedule_items, payments | 1:N | | items C, payments R | Payments never cascade |
| property_projects → property_units → property_unit_events | 1:N:N | ‡ | R / C | |
| property_units → bookings (reservation), site_visits, shortlists | 1:N | | R / R / C | One active reservation per unit (partial unique) |
| site_visits → site_visit_slots | 1:N | | C | |
| knowledge_bases → knowledge_sources → knowledge_chunks | 1:N:N | | C | |
| assistant_threads → assistant_messages → action_proposals | 1:N:N | | C / N | |
| files → file_attachments | 1:N | | C | Attachment rows are links |
| integration_connections → integration_runs, inbound_events | 1:N | | C / R | |

Checks performed: **no circular hard dependencies** (quotes ↔ projects is one-directional; leads ↔ quotes is via
`quotes.lead_id` only); **no false one-to-one** (contacts ↔ leads was 1:1 in the prototype — now 1:N, a person can enquire
twice; quote ↔ booking is 1:N to allow a cancelled then re-made reservation); **many-to-many made explicit**
(contacts↔units, users↔orgs, users↔units, units↔branches, leads↔units via shortlists). Orphan risk remains only for the
polymorphic references (C-26).

## 4. Tenant isolation review

| Check | Result |
| --- | --- |
| Stable tenant id | `orgs.id` UUID v7, never reused |
| Every tenant row scoped | `org_id NOT NULL` + RLS; voice-ai test fails if an `org_id` table lacks a policy (verified passing) |
| App cannot bypass | App role `voice_app`: not owner, `NOBYPASSRLS` (verified by test) |
| Missing context | Zero rows (verified by test) |
| Business-unit boundary | **Gap in the implementation:** voice-ai RLS knows only `app.org_id`. Add `app.bu_ids` / `app.bu_scope` and a restrictive unit policy on unit-owned tables (design §4 of the plan). Contacts use an `EXISTS` policy through `contact_business_units` |
| Users across orgs | Read policies allow a user to see their own memberships in other orgs only (implemented) |
| Unique constraints | All tenant uniques lead with `org_id` (e.g. `(org_id, phone_e164)`, `(org_id, business_unit_id, number)`) |
| Cross-tenant FKs | Impossible with composite `(org_id, id)` FKs — **not yet in voice-ai's 6 tables** (they use single-column FKs, safe only because RLS hides other orgs). Use composite FKs for all new tables; retrofit `memberships.role_id/team_id` in the next migration |
| Background jobs | Job payload carries org/unit/actor; worker runs `TenantDb.as()` (implemented pattern) |
| Redis | Keys prefixed `org:{id}:` (designed); rate-limit keys use email/IP (no tenant data) |
| Object storage | `org/{org_id}/…`; presigned URLs short-lived |
| Audit ownership | `audit_log.org_id NOT NULL`; platform events use a platform audit stream (null org) via the platform role |
| Public tokens | Resolved by a `SECURITY DEFINER` lookup returning only the owning org and resource; request continues in that org's context |
| Voice worker | No database credentials; per-call token (org, call, tools, expiry) |

## 5. Industry configuration review

Verified per business type in the UI (inventory §8): lead fields, pipeline stages, terminology, modules, qualification
questions, quotation preset, handover label, catalogue/booking/appointment names differ; **dispositions** (call outcomes)
are shared; **reports** differ only by KPI labels and the real-estate overview. Placement:

| Need | Placement | Why |
| --- | --- | --- |
| Shared lifecycle (lead, contact, task, quote, booking, call) | Core relational tables | Same behaviour for every type; reporting across units |
| Terminology, modules, KPI labels | Business-unit configuration seeded from the type | Pure configuration |
| Lead/contact/account/task/booking/unit fields | `field_definitions` + validated JSONB with GIN | Varies per unit, needs validation and filtering; avoids hundreds of columns and EAV joins |
| Stages, statuses | `pipelines`/`pipeline_stages` with category | Reports need won/lost semantics |
| Questions | Versioned question sets | Answers must stay readable after edits |
| Real estate inventory, requirements, visits, reservations | Dedicated tables | Own lifecycle, constraints (no double booking, one active reservation), reports |
| Education admissions, clinic appointments with practitioners | **Not yet** — the UI uses generic bookings and appointments; `crm`'s education tables (courses, counselling, admissions, fees) are the reference when those screens exist | Avoid building tables no screen uses |

## 6. Indexes, constraints, lifecycle

Validated from the plan; corrections: composite FK targets (`unique (org_id, id)` and `(org_id, business_unit_id, id)`)
on every parent; partial unique for one default pipeline, one open conversation per contact/channel/unit, one active
reservation per unit, one pending invitation per email; check `paid_paise <= total_paise`; exclusion constraint on
confirmed visit slots. Retention follows voice-ai defaults for calls (recordings 90 days, utterances 2 years, events
1 year, usage 7 years) plus org policy for messages and inbound payloads. Partitioning only for `audit_log` and
`usage_events` at launch; `activities`, `messages`, `call_utterances`, `call_events`, `workflow_run_steps` when they pass
~100 M rows. Backups: RDS PITR + quarterly restore drill.

## 7. Verdict

The logical schema now covers every persisted value in the audited UI (see the [coverage matrix](10-ui-database-coverage.md)),
reuses the implemented and designed voice-ai tables instead of duplicating them, and fixes the integrity defects in the
earlier plan (C-05, C-06, C-07, C-10, C-13, C-18). It is **ready for approval as a logical schema**. It is **not** yet DDL: migrations are written in the
implementation phase, starting with the identity extensions (C-28, C-08, composite FKs, unit-level RLS).
