# UI-to-database coverage matrix

Each row is a screen element or user action from the [UI inventory](../audit/01-ui-inventory.md) (built from source and
from the browser crawl). Tables and columns are the **revalidated** baseline ([database audit](09-database-audit.md)).
Status: **✓** mapped · **D** derived/calculated, nothing stored · **Cl** client-only by design · **?** mapped but waits
for a clarification in the [register](12-corrections-register.md). Relationship shorthand uses FK column names.

## Shell
| UI screen / action | Data displayed or collected | Tables | Required columns | Relationships | Status |
| --- | --- | --- | --- | --- | --- |
| Business type switcher | unit name, type name, subtitle | business_units, industry_templates, memberships, membership_business_units | name, display_name, industry_template_id, summary | user → units allowed | ✓ |
| Search palette | leads, customers, quotations, properties, units, tasks, quick actions, pages | contacts, contact_business_units, leads, quotes, property_projects, property_units, tasks, business_unit_modules | full_name, email, phone_e164, title, number, name, location | all within unit | ✓ (pages: Cl) |
| Notifications, mark all read | message, read state | notifications | title, read_at | membership | ✓ |
| Profile: theme, appearance, favourites, demo role | preferences, starred leads | users, record_favourites | preferences, entity_type, entity_id | | ✓ (demo role: demo tenants only) |
| Copilot drawer | threads, answers, sources, proposals | assistant_threads, assistant_messages, action_proposals, files | content, sources, payload, status | thread → messages → proposal | ✓ |
| Toasts, menus, shortcuts, walkthrough | — | — | — | — | Cl |
| Auth: sign in / up / forgot / reset | email, password, name | users, auth_tokens | email, password_hash, token_hash, expires_at | | ✓ |
| Onboarding (business, type, company type, sub-industry, brand, invites, method, modules, stages, fields, agents, follow-up rule, template, questions, samples, metrics) | all wizard fields | orgs, memberships, roles, business_units, business_unit_modules, pipelines, pipeline_stages, field_definitions, message_templates, qualification_*, invitations, assistant_agents, automation_rules, document_templates, files, business_unit_settings | legal_name, company_type, segment_id, display_name, … | one transaction | ✓ (agents + follow-up rule: C-22) |

## Home and real estate overview
| UI screen / action | Data | Tables | Required columns | Relationships | Status |
| --- | --- | --- | --- | --- | --- |
| KPI cards, sparklines (7/30/90, owner filter) | counts, values per week | leads, pipeline_stages, calls | created_at, value_paise, stage category, owner_user_id | leads → stages | D |
| Hero: people to call, appointments today, overdue | queue, tasks | leads, calls, tasks | last_contacted_at, intent_score, due_date, status | | D |
| Call next list | name, stage, source, intent, called? | leads, contacts, lead_sources, calls | | lead → contact | D |
| Pipeline bars | count and value per stage | leads, pipeline_stages | stage_id, value_paise | | D |
| Recent activity | latest activities | activities, leads | occurred_at, body | | ✓ |
| Team | leads and won value per owner | leads, memberships, users | owner_user_id, status | | D |
| RE overview metrics, funnel, attention, projects at a glance, agents, sources, cost per lead | | leads, site_visits, bookings, property_units, marketing_campaigns, workflow_runs, lead_attribution | first_response_seconds, status, spend_paise | | D |

## Leads, deals, lead page
| UI screen / action | Data | Tables | Required columns | Relationships | Status |
| --- | --- | --- | --- | --- | --- |
| Table columns: name/email, company, stage, owner, source, value, intent, verification | | leads, contacts, accounts, pipeline_stages, users, lead_sources | full_name, email, name, value_paise, intent_score, verification_status | lead → contact, account, stage, owner, source | ✓ |
| Stage strip counts, filters (stage, owner, source, verification), search, sort, paging | | leads (+ joins) | indexed columns | | ✓ |
| Board columns + value per stage; drag | | leads | stage_id, value_paise | | ✓ |
| Deal summary: pipeline value, weighted forecast | | leads, pipeline_stages | value_paise, probability_pct, category | | D |
| New / edit lead (name, company, email, phone, stage, owner, source, value, custom fields, tags) | | contacts, contact_business_units, accounts, leads, activities, lead_assignment_history | all listed | contact upsert by phone/email, link to unit | ✓ |
| Duplicate warning | match by phone/email | contacts | phone_e164, email | | D |
| Stage move dialog (outcome, next action, manual/suggested) | latest call summary, latest note | leads, lead_stage_history, activities, call_analysis | outcome, next_action, mode | lead → history | ✓ |
| Bulk assign, bulk stage, bulk delete | | leads, lead_assignment_history, lead_stage_history | owner_user_id, deleted_at | | ✓ |
| Import CSV (name, company, email, phone; dedupe) | | files, imports, contacts, contact_business_units, leads | mapping, totals | | ✓ |
| Export CSV | | leads (+ joins) | | | D |
| Saved views | name + filters | saved_views | filters jsonb | user | ✓ |
| Columns chooser, view switch | | — | | | Cl |
| Lead page header (name, company, stage, email, phone) | | leads, contacts, accounts | | | ✓ |
| Next action (mark done / call now / open task / create quotation / schedule) | | leads, calls, tasks, quotes | next_action, last_contacted_at | | ✓ |
| Stage track | | pipeline_stages | position | | ✓ |
| Timeline (notes, calls, follow-ups, quotes, visits, documents) + filters | | activities, calls, quotes, site_visits, file_attachments | type, occurred_at | lead → each | ✓ |
| Save note, schedule follow-up, upcoming list | | activities, tasks, task_reminders | body, due_date | | ✓ |
| Documents tab upload | file name, date | files, file_attachments, activities | original_name, storage_key | | ✓ |
| Related: quotations, appointments, shortlisted properties | | quotes, tasks, site_visits, property_shortlists | | | ✓ |
| Customer requirements (custom fields, locations, budget, source, tags) | | leads, lead_property_requirements, contact_business_units | custom_fields, budget_* | | ✓ |
| Requirements questions save | | lead_qualifications | answers, status | | ✓ |
| Sales status, lead signals (intent, fraud risk, verified) | | leads, contacts | intent_score, risk_score, verification_status | | ✓ |
| Property journey | | leads, quotes, bookings | derived position | | D |
| Favourite | | record_favourites | | | ✓ |

## Customers
| UI screen / action | Data | Tables | Required columns | Relationships | Status |
| --- | --- | --- | --- | --- | --- |
| People list (name, email, company, relationship, owner), search, sort, page | | contacts, contact_business_units, accounts, users | relation, owner_user_id | contact ↔ unit | ✓ |
| Person new/edit/delete (+ custom fields, related lead) | | contacts, contact_business_units | custom_fields, notes | | ✓ |
| Person drawer: open lead, simulate call, communication activity | | leads, conversations, messages | | | ✓ |
| Companies list/new/edit/delete (sector, city, owner, status, website, notes) | | accounts | all | | ✓ |
| Company drawer: related contacts, pipeline records | | contact_business_units, leads | account_id | | ✓ |
| Export | | contacts / accounts | | | D |

## Qualification
| UI screen / action | Data | Tables | Required columns | Relationships | Status |
| --- | --- | --- | --- | --- | --- |
| Queue tabs and search (unqualified, qualified, high priority, follow-up, disqualified, manual review) | owner, status, intent, verification, next action | leads, lead_qualifications, contacts | status, next_action | lead 1:1 qualification | ✓ |
| Qualification form (answers, notes, result, callback) | | lead_qualifications, tasks, activities | answers, evidence, status | | ✓ |
| Configure questions (sub-industry, lines, required) | | qualification_question_sets, qualification_questions, business_units | segment_id, label, required, position | set versions | ✓ |

## Calls and voice studio (voice-ai tables)
| UI screen / action | Data | Tables | Required columns | Relationships | Status |
| --- | --- | --- | --- | --- | --- |
| Overview KPIs (calls, connect rate, avg talk, callbacks due), outcomes, languages, recent | | calls, call_daily_stats, call_analysis, tasks | status, outcome_key, duration_s, language_detected | | D |
| Call desk queue, Today ranking | | leads, calls, tasks | last_contacted_at, intent_score | | D |
| Start call (lead, language, consent) | | calls, contact_consents, suppression_entries | lead_id, contact_id, requested_language, consent | call → lead, contact | ✓ |
| Live: ringing, transcript, mute, hold, take over, end and save | | calls, call_events, call_utterances, call_transfers | status, seq, text | | ✓ (live controls need the voice service; simulated until then) |
| Call page: summary, needs, concerns, next step, transcript replay | | call_analysis, call_extracted_fields, call_utterances | summary, key/value, t_start_ms | | ✓ |
| Save disposition + notes | | calls, call_notes, activities | outcome_key, body | | ✓ |
| Schedule callback | | tasks | call_id, due_date, type=callback | | ✓ |
| Earlier calls | | calls | lead_id | | ✓ |
| Call history table | | calls | | | ✓ |
| Campaigns: list with progress, create (name, agent, language, schedule, retry, handover, script, questions, leads, consent), run next | | campaigns, campaign_contacts, agents, contact_consents | schedule, retry_rules, agent_overrides, lead_id, status | campaign → members → calls | ? (C-15) |
| Voice studio config (name, campaign, language, voice, script, knowledge, inbound, outbound, consent) | | agents, agent_versions, voice_profiles, knowledge_bases | direction, config | | ? (C-16) |
| Voice studio sample calls, request handover | | calls (is_test), call_transfers | | | ✓ |

## Calendar, tasks, operations
| UI screen / action | Data | Tables | Required columns | Relationships | Status |
| --- | --- | --- | --- | --- | --- |
| Month grid, events by day, drag reschedule, create on day | | tasks | due_date, starts_at, type | | ✓ |
| Tasks list (scope, status, overdue, search, sort, page), complete (recurrence), edit, delete | | tasks, task_reminders | recurrence, series_id, completed_at | | ✓ |
| Task form (name, related, type, due, owner, priority, status, reminder, recurrence, notes) | | tasks | all | task → lead/contact | ✓ |
| Operations table/board/daily briefing, workload | | projects, tasks | status, deadline | | ✓ / D |
| Create operations task (manual/text/voice, attachment, project) | | tasks, files, file_attachments | project_id | | ✓ |
| Project page status | | projects | status | project → quote, tasks | ✓ |

## Quotations
| UI screen / action | Data | Tables | Required columns | Relationships | Status |
| --- | --- | --- | --- | --- | --- |
| Register rows (title, number, customer, amount, status, updated, next step), counts, more views, search, creator/delivery filters | | quotes, quote_versions, share_links | state, total_paise, owner_user_id, delivered_version, archived_at | | ✓ |
| Saved quotation view | | saved_views | entity_type=quote | | ✓ |
| Duplicate, archive, restore, delete draft | | quotes, quote_versions, quote_events | archived_at, deleted | | ✓ |
| Reports (where quotations stand, needs attention) | | quotes | state, valid_until | | D |
| Version history view | | quote_versions | reason, created_by | | ✓ |
| Approval rules drawer | | business_unit_settings (quotes.approval), org_policies | threshold, explain flag | | ? (C-17) |
| Composer: customer pick, template pick, copy existing, blank | | leads, contacts, document_templates, quote_versions | | | ✓ |
| Ask AI / generate (text, files, images, voice) | proposal | files (+ AI phase) | | | ✓ (deterministic until AI phase) |
| Line editor (description, spec, quantity, unit, rate, discount, tax, optional, price source, cost) and packages | | quote_versions.draft | draft jsonb | version → price_item ref inside snapshot | ✓ |
| Totals, amount in words | | — | | | D (shared pricing code) |
| Validity, follow-up, terms, payment milestones, advance, discount, tax-inclusive, rounding, warranty, notes, change summary | | quote_versions, quotes | draft, valid_until, follow_up_date, reason | | ✓ |
| Branding, save as workspace defaults, logo | | business_unit_settings (quotes.defaults), files | logo file id | | ✓ |
| Local draft recovery, undo/redo | | — | | | Cl (deliberate) |
| Request approval / approve / modify / reject / edit manually | | quotes, quote_events | state, note | | ✓ |
| Simulate delivery → portal link | | quotes, share_links, quote_events | token_hash, expires_at | | ✓ |
| Export PDF / Word / print | | files (exports) | | | ✓ / Cl (print) |
| Activity and versions, compare | | quote_versions, quote_events | | | ✓ |
| Reserve unit, handover | | bookings, property_units, projects, tasks | | quote → booking / project | ✓ |
| Templates designer (all fields, sample extraction) | | document_templates, document_template_versions, files | layout | | ✓ |
| Price books (list, filters, add/edit/approve, CSV import mapping, export) | | price_items, price_item_versions, imports | rate_paise, cost_paise, tax_rate_pct, approval_status | | ✓ |
| Customer portal: open, choose package, accept/decline/revise | | share_links, quotes, quote_versions, quote_responses, quote_events, activities | package_key, response | token → quote | ✓ |

## Bookings, payments, catalogue, marketing, analytics
| UI screen / action | Data | Tables | Required columns | Relationships | Status |
| --- | --- | --- | --- | --- | --- |
| Bookings list (customer, balance due, total, outstanding, status), new/edit with instalments, delete | | bookings, payment_schedule_items, payments | total_paise, paid_paise, balance_due_date | booking → items, payments | ✓ |
| Booking detail (schedule, history, outstanding) | | same | | | ✓ / D |
| Payments list, record (≤ outstanding), receipt | | payments, files | amount_paise, method, status, reference, receipt_number | payment → booking | ✓ |
| Catalogue list/new/edit/delete | | catalog_items | category, list_price_paise, status, attributes | | ✓ |
| Marketing campaigns (source, status, start, spend, leads, qualified, conversions), period, compare | | marketing_campaigns | reported_* | | ✓ |
| Marketing integrations configure (label, notes) | | integration_connections | label, config | | ✓ |
| Analytics (spend, cost per lead/qualified/conversion, breakdowns, funnel, insight) | | marketing_campaigns, leads, conversations | | | D |

## Inbox and owner assistant
| UI screen / action | Data | Tables | Required columns | Relationships | Status |
| --- | --- | --- | --- | --- | --- |
| Thread list (name, last message, channel, unread), filters | | conversations, conversation_reads, contacts | last_message_preview, channel, status | | ✓ |
| Messages (customer, reply, internal note, time) | | messages | direction, body, sent_at | | ✓ |
| Reply / note / attachment / template / suggest reply | | messages, files, message_templates | | | ✓ (suggest: deterministic) |
| Resolve/reopen, assign, tags, summarise, create follow-up, new conversation | | conversations, tasks | status, assignee_user_id, tags | | ✓ / D (summary) |
| Owner assistant conversation, previews, approve | | assistant_threads, assistant_messages, action_proposals, tasks | | | ✓ |
| Owner account (phone, permissions, verified) | | owner_assistant_accounts | | | ✓ |
| Audit history | | action_proposals | status=executed | | ✓ |

## Intelligence, research, automation, agents, knowledge
| UI screen / action | Data | Tables | Required columns | Relationships | Status |
| --- | --- | --- | --- | --- | --- |
| Lead intelligence tiles, views, table (verification, intent, risk, duplicate) | | leads, contacts, duplicate_reviews | | | ✓ / D (duplicate match) |
| Verify selected, mark verified/unverified with reason, run checks | | contacts, verification_checks, activities | verification_status, reason | | ✓ |
| Merge preview/confirm | | contacts, contact_business_units, leads, duplicate_reviews | merged_into_id | | ✓ |
| Research tasks (name, URL, query, objective, source, schedule, fields), results, export, import mapping | | research_jobs, research_results, leads | | | ✓ |
| Automation: workflows, steps, connections, positions, validate, test, publish, enable, history | | workflows, workflow_versions, workflow_runs, workflow_run_steps | definition | | ✓ |
| Agent studio config, enable, duplicate, playground, history | | assistant_agents, assistant_agent_runs | | | ✓ |
| Knowledge sources (title, type, collection, content/URL/file, access), test a question | | knowledge_bases, knowledge_sources, files | access | | ✓ |
| Business memory | | document_templates, price_items, quotes, knowledge_sources | | | D |

## Real estate
| UI screen / action | Data | Tables | Required columns | Relationships | Status |
| --- | --- | --- | --- | --- | --- |
| Lead inbox (lead, source, campaign, project interest, arrived, agent, verification), filters | | leads, lead_attribution, contacts | campaign_name, interest_project_id | | ✓ |
| Capture lead (13 fields + custom + consent) | | inbound_events, contacts, contact_business_units, leads, lead_attribution, contact_consents, lead_assignment_history, workflow_runs, messages | | one transaction | ✓ |
| Acknowledgement, log response, opt-out, confirm consent, conversation, events | | messages, conversations, contact_consents, suppression_entries, workflow_runs | | | ✓ |
| Inventory grid/table/matrix/plot, filters, export | | property_projects, property_units | status, price | | ✓ |
| Project editor (12 fields), unit drawer (14 fields + history), CSV import | | property_projects, property_units, property_unit_events, imports, files | | | ✓ |
| Matching (requirements 13 fields, weights, matches, shortlist, compare, share, plan visit, cost sheet) | | lead_property_requirements, business_unit_settings, property_shortlists, messages | | | ✓ / D (score) |
| Visits (offer slots, calendar, list, reminder, cancel, complete/no-show, feedback) | | site_visits, site_visit_slots, share_links, tasks, workflow_runs | | | ✓ |
| Reservations (KPIs, confirm, close, pay, cancel, accepted cost sheets) | | bookings, payments, property_units, property_unit_events, quotes, leads | hold_expires_at, paid_paise | | ✓ |
| Agents & team (routing rule, reassignment, profile, queue, history) | | business_unit_settings, agent_profiles, leads, lead_assignment_history | | | ✓ |
| Rules (configure, pause, test, history) | | automation_rules, workflows, workflow_runs | | | ✓ |
| Integrations (direction, mapping, save, test, history) | | integration_connections, integration_runs | | | ✓ |
| Visit portal (slots, confirm, reschedule, cancel) | | share_links, site_visits, site_visit_slots, tasks | | | ✓ |

## Settings, administration, platform
| UI screen / action | Data | Tables | Required columns | Relationships | Status |
| --- | --- | --- | --- | --- | --- |
| Appearance | | users | preferences | | ✓ |
| Workspace (display name, timezone, locale) | | business_units | | | ✓ |
| Industry preview/apply | | industry_templates (+children), business_units, pipelines, pipeline_stages, field_definitions, business_unit_modules, leads, lead_stage_history | | | ✓ |
| Data model (fields, visibility, order, objects) | | field_definitions, custom_object_definitions | visible, position | | ✓ |
| Pipelines (add, rename, reorder, remove) | | pipeline_stages, leads | | | ✓ |
| Navigation, dashboards, notifications defaults | | business_unit_modules, business_unit_settings | | | ✓ |
| Communication templates | | message_templates | | | ✓ |
| Members (role, invite, revoke), teams, permissions matrix | | memberships, invitations, roles, teams | permissions, data_scope | | ✓ |
| Admin integrations, subscription, audit log | | integration_connections, org_subscriptions, plans, audit_log | | | ✓ |
| Subscription and usage | | org_subscriptions, usage_events | | | ✓ / D |
| Security and data | | org_policies | | | ? (C-17) |
| Reset demo data | | — (demo tenants: reseed job) | | | ✓ |
| Platform: organisations, plans, entitlements, templates, support, activity, preferences | | orgs, plans, features, industry_templates, support_requests, audit_log, platform_settings | | | ✓ |

## Summary

| Measure | Count |
| --- | --- |
| Matrix rows (screen elements and actions) | 134 |
| ✓ mapped to stored columns (incl. mixed ✓/D, ✓/Cl) | 110 |
| D derived only | 17 |
| Cl client-only by design | 3 |
| ? mapped, waiting for a clarification | 4 (C-15, C-16, C-17 ×2) |
| UI values with **no** persistence strategy | 0 |

Findings from building the matrix (all recorded in the register): fields with no target before this review (C-21
preferences, C-22 onboarding agents/rule, C-10 invitations); tables with no UI purpose (C-12); missing relationship
tables (contact_business_units, membership_business_units); data that should be derived (verification on leads,
`responded`, margin, matching score, journey position, reservation expiry, KPI values); multi-table transactions
(lead create, capture, stage move, qualification + callback, call end, quote save/transition, portal response, handover,
reservation/booking/payment, visit confirm, industry apply, onboarding) listed in the [domain model](01-domain-model.md#8-cross-module-relationships-that-drive-transactions).

Coverage claim: every **accessible** screen and action found by source reading and the crawl is mapped. Not covered:
screens that do not exist yet (number management, branches, partner/agency console), and real provider behaviour
(the UI simulates it).
