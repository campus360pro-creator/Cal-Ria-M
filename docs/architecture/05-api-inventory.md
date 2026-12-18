# API inventory and UI → API mapping

> **Revalidated 18 Dec 2026.** This document is part of the baseline. Items changed by the revalidation are marked inline with their register id; see the [corrections register](12-corrections-register.md) and [database audit](09-database-audit.md). Where this page and the audit disagree, the audit wins.

Conventions: [backend architecture §5](04-backend-architecture.md#5-api-conventions). `U` = `/v1/business-units/{unitId}`,
`T` = `/v1/tenant`, `P` = `/v1/platform`, `PUB` = `/v1/public`, `INT` = `/v1/internal`.
Every mutating call writes audit unless marked *(no audit)*. Interaction ids refer to the
[UI inventory](../audit/01-ui-inventory.md).

## 1. UI interaction → endpoint → service → entities → permission

### Shell (every screen)
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| App load: who am I, tenants, units, modules, nav aliases, role | `GET /v1/me` + `GET U/config` | identity.me, configuration.bootstrap | users, memberships, role_assignments, business_units, business_unit_modules, business_unit_settings | authenticated |
| Business type switcher | `GET T/business-units` (cached), client stores selected unit | org.listUnits | business_units, industry_templates | member of unit |
| Search (⌘K) | `GET U/search?q=` (groups: leads, customers, quotations, properties, units, tasks, pages) | crm.search | contacts, leads, quotes, property_projects, property_units, tasks | read per group |
| Quick create → New lead | see Leads | | | leads.create |
| Notifications popover / Mark all read | `GET T/notifications?unread=1`, `POST T/notifications/read-all` *(no audit)* | notifications | notifications | self |
| Profile → theme, appearance | `PATCH /v1/me/preferences` *(no audit)* | identity | users | self |
| Profile → favourites | `GET U/favourites`, `PUT/DELETE U/favourites/{type}/{id}` *(no audit)* | crm.favourites | record_favourites | self |
| Recent records | `GET U/recent` (Redis) | crm.recent | Redis | self |
| Copilot drawer | see Assistant | | | assistant.use |
| Sign in / sign up / forgot / reset | `POST /v1/auth/{sign-in,sign-up,forgot-password,reset-password,refresh,sign-out}` | identity.auth | users, user_sessions, auth_tokens | public |
| Onboarding wizard (business, type, sub-industry, modules, stages, fields, questions, samples, invites) | `POST /v1/onboarding` (one transaction: tenant, owner membership, roles, unit, pipeline, fields, questions, templates, invitations) | org.onboard | tenants, memberships, roles, business_units, pipelines, field_definitions, qualification_*, message_templates, auth_tokens, files | authenticated user |
| Product walkthrough | client only (presentation) | — | — | — |

### Home (Overview) and Real estate overview
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| KPIs, sparklines, pipeline bars, team, recent activity (range 7/30/90, owner filter) | `GET U/dashboard?range=30&owner=` | analytics.home | mv_lead_funnel_daily, leads, calls, activities | dashboard.read |
| Call next / Today agenda | `GET U/calls/queue?limit=5`, `GET U/tasks?due=today` | calling.queue, scheduling | leads, calls, tasks | calls.read, tasks.read |
| Real estate overview (funnel, attention, projects at a glance, agents, sources, cost per lead) | `GET U/real-estate/overview?range=` | analytics.realEstate | leads, site_visits, bookings, property_units, marketing_campaigns, automation_runs | dashboard.read |

### Leads (table, board, list, deals pipeline)
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| List, search, stage strip, filters (stage, owner, source, verification), sort, paging | `GET U/leads?filter…&sort&cursor`; `GET U/leads/counts?groupBy=stage` | crm.leads.list | leads, contacts, accounts | leads.read |
| Deals pipeline summary (value, weighted forecast) | `GET U/leads/summary` | crm.leads.summary | leads, pipeline_stages | leads.read |
| New / edit lead (form + custom fields + tags, duplicate warning) | `POST U/leads`, `PATCH U/leads/{id}`; `POST U/leads/duplicate-check` | crm.leads.create/update | contacts (upsert), accounts, leads, activities, lead_assignment_history | leads.create / leads.update |
| Board drag / stage select / bulk stage → Stage move dialog (manual or suggested) | `GET U/leads/{id}/stage-suggestion?target=`; `POST U/leads/stage-moves` `{leadIds, stageId, outcome, nextAction, mode}` | crm.leads.moveStage | leads, lead_stage_history, activities, outbox | leads.update |
| Bulk assign owner | `POST U/leads/assign` `{leadIds, ownerId}` | crm.leads.assign | leads, lead_assignment_history, activities | leads.assign |
| Bulk delete (confirm) | `POST U/leads/delete` `{leadIds}` (soft) | crm.leads.delete | leads | leads.delete |
| Import CSV (preview ≤ 500, dedupe by email) | `POST U/files` (presign) → `POST U/imports` `{fileId, entity:'lead', mapping}` → `GET U/imports/{id}` | crm.imports | files, import_jobs, contacts, leads | leads.import |
| Export CSV (selected or filtered) | `GET U/leads/export?filter…` (stream) | crm.exports | leads | leads.export |
| Save view / saved views / clear filters | `GET/POST/DELETE U/saved-views?entity=lead` *(no audit)* | crm.views | saved_views | self |
| Column chooser, view switch | client only | — | — | — |

### Lead page (customer workspace)
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| Load record, related quotes/calls/visits/tasks, next action, signals, property journey | `GET U/leads/{id}?include=timeline,related,qualification,property` | crm.leads.get | leads, contacts, activities, calls, quotes, tasks, site_visits, bookings, lead_property_requirements, property_shortlists | leads.read |
| Timeline filters | `GET U/leads/{id}/timeline?type=` | crm.activities | activities (+ calls, quotes, visits) | leads.read |
| Save note | `POST U/leads/{id}/notes` | crm.activities.note | activities | leads.update |
| Schedule follow-up | `POST U/tasks` `{type:'follow_up', leadId, dueDate}` | scheduling.create | tasks, task_reminders, activities | tasks.create |
| Next action → Mark done | `POST U/leads/{id}/next-action/complete` | crm.leads | leads, activities | leads.update |
| Stage track → stage dialog | `POST U/leads/stage-moves` | crm.leads.moveStage | (as above) | leads.update |
| Favourite star | `PUT/DELETE U/favourites/lead/{id}` | crm.favourites | record_favourites | self |
| Documents tab upload | `POST U/files` → `POST U/leads/{id}/attachments` | files | files, file_attachments, activities | leads.update |
| Requirements (qualification answers inline) | `PUT U/leads/{id}/qualification` | qualification.save | lead_qualifications, activities | leads.update |
| Call / Log a call / Schedule appointment / Create quotation / Customer inbox / Ask Copilot / Property matching | navigation to the owning screen | — | — | — |

### Customers (People, Companies)
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| List, search, status filter, sort, paging | `GET U/contacts`, `GET U/accounts` | crm.contacts / crm.accounts | contacts, accounts | contacts.read |
| New / edit / delete (+ custom fields, related record) | `POST/PATCH/DELETE U/contacts/{id}`, `…/accounts/{id}` | crm | contacts, accounts, activities | contacts.create/update/delete |
| Detail drawer (related contacts, pipeline records, communication activity) | `GET U/contacts/{id}?include=conversations,leads`; `GET U/accounts/{id}?include=contacts,leads` | crm | contacts, accounts, leads, conversations, messages | contacts.read |
| Export | `GET U/contacts/export` | crm.exports | contacts | contacts.export |

### Qualification
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| Queue tabs (unqualified, qualified, high priority, follow-up, disqualified, manual review), search | `GET U/qualifications/queue?status=&q=` | qualification.queue | leads, lead_qualifications | leads.read |
| Review lead → save answers, result, notes, callback date | `PUT U/leads/{id}/qualification` (+ optional `callbackDate` creates task) | qualification.save | lead_qualifications, tasks, activities | leads.update |
| Configure questions (sub-industry, required with *) | `GET/PUT U/qualification/question-set` | qualification.configure | qualification_question_sets, qualification_questions | settings.manage |

### Calls (overview, desk, today, history, campaigns, call page) and Voice studio
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| Overview KPIs, outcomes, languages, recent | `GET U/calls/stats?range=` , `GET U/calls?limit=6` | calling.stats | calls, mv_call_stats_daily | calls.read |
| Call desk queue, Today ranking | `GET U/calls/queue?view=desk|today` | calling.queue | leads, calls, tasks | calls.read |
| Start call (language, consent) → live → end and save | `POST U/calls` `{leadId, language, consentConfirmed, mode}` → `PATCH U/calls/{id}` events → `POST U/calls/{id}/complete` (Phase 10: AI service drives states via INT callbacks) | calling.start/complete | calls, call_transcript_segments, contact_consents, activities, usage_events | calls.create |
| Mute / hold / take over | `POST U/calls/{id}/control` `{action}` (Phase 10; today simulated) | calling.control | calls, call_handover_requests | calls.create |
| Call page: transcript replay | `GET U/calls/{id}?include=transcript` | calling.get | calls, call_transcript_segments | calls.read |
| Save disposition / notes | `PATCH U/calls/{id}/disposition` | calling.dispose | calls, activities | calls.update |
| Schedule callback | `POST U/calls/{id}/callback` `{date}` | calling.callback | calls, tasks | calls.update |
| Move lead to stage | `POST U/leads/stage-moves` | crm | | leads.update |
| Call history table | `GET U/calls?cursor` | calling.list | calls | calls.read |
| Campaigns list, create (review → confirm), run next queued call | `GET/POST U/call-campaigns`, `POST U/call-campaigns/{id}/members/next` | calling.campaigns | call_campaigns, call_campaign_members, contact_consents | campaigns.manage |
| Voice studio: configuration | `GET/PUT U/voice-agents/{id}` | calling.voiceAgents | voice_agents | voice.manage |
| Voice studio: simulate call, request handover | `POST U/voice-agents/{id}/test-calls`; `POST U/calls/{id}/handover` | calling | calls, call_handover_requests | voice.manage |

### Calendar and Tasks
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| Month grid, Today / prev / next | `GET U/tasks?from=&to=` | scheduling.range | tasks | tasks.read |
| Day click → new appointment; `#calendar/new-<lead>` | `POST U/tasks` `{type:'appointment'}` | scheduling.create | tasks, task_reminders, activities | tasks.create |
| Drag event to another day | `PATCH U/tasks/{id}` `{dueDate}` | scheduling.reschedule | tasks, task_reminders | tasks.update |
| Tasks list (scope my/team/all, status filter, overdue view, search, sort, page) | `GET U/tasks?scope=&status=&overdue=1` | scheduling.list | tasks | tasks.read |
| Complete task (creates next recurrence) | `POST U/tasks/{id}/complete` | scheduling.complete | tasks, task_reminders | tasks.update |
| Edit / delete task | `PATCH/DELETE U/tasks/{id}` | scheduling | tasks | tasks.update/delete |
| Export | `GET U/tasks/export` | scheduling | tasks | tasks.read |

### Quotations
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| Register: status tabs + counts, more views, search, creator/delivery filters, saved view, export | `GET U/quotes?state=&view=&q=&createdBy=&delivered=`; `GET U/quotes/counts`; `GET U/quotes/export` | quotations.list | quotes, quote_versions | quotes.read |
| Row menu: duplicate / archive / restore / delete draft | `POST U/quotes/{id}/duplicate|archive|restore`, `DELETE U/quotes/{id}` (expectedVersion) | quotations.manage | quotes, quote_versions, quote_events | quotes.create / quotes.update / quotes.delete |
| Reports, version history views | `GET U/quotes/reports`, `GET U/quotes/versions?cursor` | quotations | quotes, quote_versions | quotes.read |
| Approval rules drawer | `GET/PUT U/settings/quotes.approval` | configuration | business_unit_settings | quotes.approve |
| Composer start: choose customer, existing quotation copy, template | `GET U/leads?q=` , `GET U/quotes/{id}/versions/current` | — | | quotes.create |
| Ask AI / Generate quotation (text, voice, image, files) | `POST U/quotes/assist` → proposal (Phase 10 real AI; until then deterministic) | quotations.assist | price_items, document_templates | quotes.create |
| Add from price list | `GET U/price-items?usable=1&q=` | catalog | price_items | quotes.create |
| Save draft (new version; local recovery stays client-side) | `POST U/quotes` / `POST U/quotes/{id}/versions` `{expectedVersion, draft, reason}` | quotations.save | quotes, quote_versions, quote_lines, number_sequences, activities | quotes.create / quotes.update |
| Totals preview while editing | client `packages/domain` pricing (same code as server) | — | — | — |
| Templates drawer / branding / save as workspace defaults | `GET U/document-templates?status=active`, `GET /v1/catalog/document-presets`, `PUT U/settings/quotes.defaults`, `POST U/files` (logo) | quotations.templates | document_templates, business_unit_settings, files | quotes.create / settings.manage |
| Review → Request approval | `POST U/quotes/{id}/transitions` `{action:'submit', expectedVersion}` | quotations.transition | quotes, quote_approvals, quote_events, outbox | quotes.update |
| Owner approval: approve / request modification / reject / edit manually | `POST U/quotes/{id}/transitions` `{action:'approve'|'revise'|'reject', note}` | quotations.transition | quotes, quote_approvals, quote_events | quotes.approve (+ owner above threshold) |
| Simulate delivery → share link | `POST U/quotes/{id}/transitions` `{action:'deliver', channels}` | quotations.deliver | quotes, share_links, quote_events, messages (later) | quotes.send |
| Open customer portal (internal preview) | `GET U/quotes/{id}/portal-link` | quotations | share_links | quotes.read |
| Export PDF / Word / print | `POST U/quotes/{id}/exports` `{format}` → file (worker) or client render for preview | quotations.documents | files | quotes.read |
| Activity and versions, compare versions | `GET U/quotes/{id}?include=versions,events`; `GET U/quotes/{id}/versions/{n}` | quotations | quote_versions, quote_events | quotes.read |
| Reserve property unit (accepted cost sheet) | `POST U/real-estate/reservations` `{quoteId, holdExpiresAt}` | realEstate.reserve | bookings, property_units, property_unit_events, leads, activities | bookings.create |
| Operational handover | `POST U/quotes/{id}/handover` `{title, ownerId, deadline, milestones, documents}` | operations.handover | projects, tasks, quotes, quote_events, activities | projects.create |
| Templates screen: gallery, designer, duplicate, new, save draft, approve and activate, logo upload, sample extraction | `GET/POST/PATCH U/document-templates`, `POST U/document-templates/{id}/activate`, `POST U/document-templates/extract` `{fileIds}` | quotations.templates | document_templates, document_template_versions, files | templates.manage / templates.approve |
| Price books: list, filter, add/edit (save for review), approve, import CSV with mapping, export | `GET/POST/PATCH U/price-items`, `POST U/price-items/{id}/approve`, `POST U/imports` `{entity:'price_item'}`, `GET U/price-items/export` | catalog.prices | price_items, price_item_versions, import_jobs | prices.manage / prices.approve |

### Customer quote portal `/quote/:token` (public)
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| Open (records first view) | `GET PUB/quotes/{token}` | quotations.portal | share_links, quotes, quote_versions, quote_events | token |
| Choose package; accept / decline / request revision (confirm) | `POST PUB/quotes/{token}/responses` `{packageKey, response}` + `Idempotency-Key` | quotations.portal.respond | quote_responses, quotes, quote_events, activities, outbox | token |
| Print | client only | — | — | — |

### Bookings, Payments, Catalogue, Operations (Delivery)
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| Bookings list/search/filter/sort/export; new/edit with instalments; delete (blocked if payments) | `GET/POST/PATCH/DELETE U/bookings`, `PUT U/bookings/{id}/schedule` | commerce.bookings | bookings, payment_schedule_items | bookings.* |
| Booking detail (schedule, payment history, outstanding) | `GET U/bookings/{id}?include=schedule,payments` | commerce | bookings, payments | bookings.read |
| Payments list; record/edit (≤ outstanding); receipt print | `GET/POST/PATCH U/payments`, `GET U/payments/{id}/receipt` | commerce.payments | payments, bookings, files | payments.* |
| Catalogue list / new / edit / delete | `GET/POST/PATCH/DELETE U/catalog-items` | catalog | catalog_items | catalog.* |
| Operations: table / board / daily briefing | `GET U/projects?view=`, `GET U/tasks?due=lte:today&status=open`, `GET U/tasks/workload` | operations, scheduling | projects, tasks | projects.read |
| Create operations task (manual / text / voice; attachment) | `POST U/tasks` (+ `POST U/files`) | scheduling | tasks, files, file_attachments | tasks.create |
| Project page: status change | `PATCH U/projects/{id}` `{status}` | operations | projects | projects.update |

### Inbox (Communications) and WhatsApp owner assistant
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| Threads list (status, channel, search), unread | `GET U/conversations?status=&channel=&q=` | communications | conversations, conversation_reads | inbox.read |
| Open thread (marks read) | `GET U/conversations/{id}/messages`, `POST U/conversations/{id}/read` *(no audit)* | communications | messages, conversation_reads | inbox.read |
| Reply / internal note / attachment / template / suggest reply | `POST U/conversations/{id}/messages` `{direction, body, templateId, fileIds}`; `GET U/message-templates?channel=` | communications.send | messages, conversations, files, outbox | inbox.reply |
| Resolve / reopen, assign, tags | `PATCH U/conversations/{id}` | communications | conversations | inbox.manage |
| Summarise conversation | `POST U/conversations/{id}/summary` (Phase 10 AI; until then extractive) | assistant | messages | inbox.read |
| Create follow-up | `POST U/tasks` `{type:'follow_up', contactId}` | scheduling | tasks | tasks.create |
| New conversation (customer, channel; reuses open thread) | `POST U/conversations` | communications | conversations | inbox.reply |
| Owner assistant: conversation, quick prompts, preview, approve action | `POST U/assistant/threads/{id}/messages` `{kind:'owner_whatsapp'}`; `POST U/action-proposals/{id}/approve|reject` | assistant | assistant_threads, assistant_messages, action_proposals, tasks | assistant.owner |
| Owner account mapping | `GET/PUT U/owner-assistant/account` | assistant | owner_assistant_accounts | settings.manage |
| Audit history | `GET U/action-proposals?origin=owner_assistant&status=executed` | assistant | action_proposals | assistant.owner |

### Marketing, Analytics, Integrations
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| Campaigns list/new/edit/delete (period filter, compare) | `GET/POST/PATCH/DELETE U/marketing-campaigns?period=` | marketing | marketing_campaigns | marketing.* |
| Analytics (attribution, sales, team, communication; funnel; insight) | `GET U/analytics?dimension=&period=&compare=1` | analytics | materialised views | reports.read |
| Integrations (configure source label/notes; connector mapping; test locally; save) | `GET/POST/PATCH U/integrations` (+ `T/integrations` tenant-wide), `POST U/integrations/{id}/test` | integrations | integration_connections, integration_runs | integrations.manage |
| Inbound webhook (lead capture from Meta/Google/forms/portals/WhatsApp) | `POST PUB/webhooks/{connectionId}` (signature) | integrations.ingest → crm | inbound_events, contacts, leads, lead_attribution, contact_consents | signed |

### Lead intelligence, Research
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| Views (verified, unverified, suspicious, duplicates, enrichment, qualification, review), search | `GET U/intelligence/leads?view=&q=` | intelligence | leads, verification_checks, duplicate_reviews | intelligence.read |
| Verify selected / mark verified/unverified with reason | `POST U/intelligence/verifications` `{leadIds, verified, reason}` | intelligence.verify | leads, contacts, verification_checks, activities | intelligence.manage |
| Run contact checks | `POST U/leads/{id}/checks` | intelligence.check | verification_checks, leads | intelligence.manage |
| Preview / confirm merge | `GET U/duplicates/{a}/{b}/merge-preview`, `POST U/duplicates/merge` | intelligence.merge | contacts, leads, activities, duplicate_reviews | leads.merge |
| Research: tasks list, create (run), export, review import mapping, import to leads | `GET/POST U/research-jobs`, `POST U/research-jobs/{id}/runs`, `GET …/results`, `POST U/research-jobs/{id}/import` | intelligence.research | research_jobs, research_results, leads, contacts | research.manage |

### Automation, Property rules, Agent studio, Knowledge, Business memory, Copilot
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| Workflow select, new from template, add/connect/remove steps, save step, validate, test, publish, enable/pause, history | `GET/POST U/workflows`, `PUT U/workflows/{id}/draft` `{definition}`, `POST …/validate`, `POST …/test` `{condition}`, `POST …/publish`, `PATCH …` `{enabled}`, `GET …/runs` | automation | workflows, workflow_versions, automation_runs, automation_run_steps | automation.manage |
| Property rules: select, configure, pause/enable, run simulated rule, history | `GET/PATCH U/automation-rules/{id}`, `POST …/test` `{leadId}`, `GET …/runs` | automation | automation_rules, automation_runs | automation.manage |
| Agent studio: list, create, configure, enable/disable, duplicate, playground run, history | `GET/POST/PATCH U/ai-agents`, `POST U/ai-agents/{id}/duplicate`, `POST U/ai-agents/{id}/runs` | assistant.agents | ai_agents, ai_agent_runs | agents.manage |
| Knowledge: collections filter, search, add source (text/FAQ/website/document), access level, test a question | `GET/POST/PATCH U/knowledge-sources`, `POST U/knowledge/ask` | knowledge | knowledge_collections, knowledge_sources, files | knowledge.manage / knowledge.read |
| Business memory search / open source | `GET U/business-memory?q=` | knowledge | read model | knowledge.read |
| Copilot: threads, history, new, ask (with attachment), sources, approve/reject proposed task/quote | `GET/POST U/assistant/threads`, `POST U/assistant/threads/{id}/messages`, `POST U/action-proposals/{id}/approve|reject` | assistant | assistant_threads, assistant_messages, action_proposals, tasks, quotes | assistant.use (+ target permission on approve) |

### Real estate (`#estate/*`) and visit portal
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| Property lead inbox: list/search/source filter; capture lead (dedupe + assignment + acknowledgement) | `GET U/real-estate/intake?source=&q=`; `POST U/real-estate/intake` (same pipeline as webhooks) | realEstate.intake → crm | leads, contacts, lead_attribution, contact_consents, lead_assignment_history, automation_runs | leads.create |
| Lead capture panel: acknowledgement, log response, opt-out, confirm consent | `POST U/leads/{id}/consents`, `POST U/conversations/{id}/messages` (inbound log), `POST U/automation-rules/{key}/run` | consent, communications, automation | contact_consents, messages, automation_runs | leads.update |
| Inventory: projects grid/table, project page, unit drawer, add/edit project & unit, floor matrix/plot layout, filters, export, CSV import with template | `GET/POST/PATCH U/real-estate/projects`, `GET/POST/PATCH U/real-estate/units`, `GET U/real-estate/units/export`, `POST U/imports` `{entity:'property_unit'}` | realEstate.inventory | property_projects, property_units, property_unit_events, import_jobs, files | inventory.manage |
| Find properties: requirements form, matches, scoring rules, shortlist, compare, WhatsApp share, plan visit, cost sheet | `PUT U/leads/{id}/property-requirements`, `GET U/leads/{id}/property-matches`, `PUT U/settings/real_estate.matching`, `PUT/DELETE U/leads/{id}/shortlist/{unitId}`, `POST U/leads/{id}/property-shares` | realEstate.matching | lead_property_requirements, property_shortlists, business_unit_settings, messages | leads.update |
| Site visits: calendar week, list filter, offer slots (link), reminder, cancel, complete / no-show with feedback, cost sheet | `GET U/real-estate/visits?from=&to=&status=`, `POST U/real-estate/visits`, `POST …/{id}/reminders`, `POST …/{id}/cancel`, `POST …/{id}/outcome` | realEstate.visits | site_visits, site_visit_slots, share_links, tasks, leads, automation_runs | visits.manage |
| Reservations: list/filter, accepted cost sheets awaiting, confirm booking, close deal, record payment, cancel | `GET U/real-estate/reservations`, `POST U/bookings/{id}/transitions` `{action:'confirm'|'close'|'cancel'}`, `POST U/payments` | commerce + realEstate | bookings, payments, property_units, property_unit_events, leads | bookings.manage, payments.create |
| Agents & team: routing rule, manual reassignment, agent profile, unassigned queue, assignment history | `PUT U/settings/leads.assignment`, `POST U/leads/assign`, `GET/POST/PATCH U/agents`, `GET U/leads?owner=unassigned` | access.agents, crm | agent_profiles, channel_partners, lead_assignment_history | team.manage |
| Visit portal `/visit/:token`: view, confirm/reschedule slot, cancel | `GET PUB/visits/{token}`, `POST PUB/visits/{token}/confirm` `{slotId}`, `POST PUB/visits/{token}/cancel` | realEstate.visitPortal | share_links, site_visits, site_visit_slots, tasks, leads, outbox | token |

### Settings, Administration, Subscription, Security, Platform
| UI interaction | Endpoint | Service | Entities | Permission |
| --- | --- | --- | --- | --- |
| Appearance | `PATCH /v1/me/preferences` | identity | users | self |
| Workspace (display name, timezone, locale) | `PATCH U` / `PUT U/settings/regional` | org | business_units, business_unit_settings | settings.manage |
| Industry (preview, apply template with stage mapping) | `GET /v1/catalog/industry-templates/{key}`; `POST U/industry-template` `{templateKey, stageMapping}` | configuration.applyTemplate | business_units, pipelines, pipeline_stages, field_definitions, business_unit_modules, leads, lead_stage_history | settings.manage |
| Data model: custom fields add/edit/remove, visibility, order; custom objects | `GET/POST/PATCH/DELETE U/field-definitions`, `PUT U/field-definitions/order`, `GET/POST/DELETE U/custom-objects` | configuration | field_definitions, custom_object_definitions | settings.manage |
| Pipelines: add, rename, reorder, remove (move records) | `POST/PATCH U/pipelines/{p}/stages`, `PUT …/stages/order`, `DELETE …/stages/{id}?moveTo=` | configuration | pipeline_stages, leads, lead_stage_history | settings.manage |
| Navigation (modules, aliases) | `PUT U/modules` | configuration | business_unit_modules | settings.manage |
| Dashboards (widgets) | `PUT U/settings/dashboard.widgets` | configuration | business_unit_settings | settings.manage |
| Communications templates add/edit/delete | `GET/POST/PATCH/DELETE U/message-templates` | communications | message_templates | settings.manage |
| Notifications preferences | `PUT U/settings/notifications.defaults` (+ per-user `PUT /v1/me/notification-preferences`) | configuration | business_unit_settings | settings.manage / self |
| Members: directory, role change, invite, revoke | `GET T/members`, `PATCH T/members/{id}/roles`, `POST T/invitations`, `DELETE T/invitations/{id}` | access | memberships, role_assignments, auth_tokens | members.manage |
| Teams | `GET/POST T/teams`, `GET/POST T/departments` | org | teams, departments, team_members | members.manage |
| Permissions matrix | `GET T/roles`, `PUT T/roles/{id}/permissions` | access | roles, role_permissions | roles.manage |
| Integrations (tenant-wide) | `GET/POST/PATCH T/integrations` | integrations | integration_connections | integrations.manage |
| Subscription (usage vs limits, plan) | `GET T/subscription`, `POST T/subscription/plan-change-preview`, `POST T/subscription/plan-change` | billing | org_subscriptions, plans, usage_events | billing.manage |
| Audit log | `GET T/audit-log?cursor` | audit | audit_log | audit.read |
| Subscription and usage page (commercial terms, metered usage) | `GET T/subscription/usage`, `PUT T/subscription/terms` (platform-controlled fields read-only for tenants) | billing | org_subscriptions, usage_events | billing.manage |
| Security and data (policy, reset demo data) | `GET/PUT T/policy`; demo reset `POST T/demo/reset` (demo tenants only) | access | org_policies | security.manage |
| Platform: organisations (plan, status), plans, entitlements, templates registry, support requests, system activity, preferences | `GET/PATCH P/tenants`, `GET P/plans`, `PUT P/entitlements`, `GET P/industry-templates`, `GET/POST/PATCH P/support-requests`, `GET P/audit-log`, `PUT P/settings` | platform | platform.* , audit_log | platform staff |

## 2. Internal and machine endpoints (no screen)

| Endpoint | Purpose |
| --- | --- |
| `POST INT/ai/calls/{id}/events` | AI service call lifecycle callbacks (Phase 10) |
| `POST INT/ai/calls/{id}/transcript` | Transcript segments |
| `POST INT/ai/proposals` | AI-generated suggestions (lead updates, quote drafts) → `action_proposals` |
| `GET INT/ai/context/{callId}` | Scoped lead/agent context for an authorised call |
| `POST INT/usage` | Usage events from the AI service |
| `POST PUB/telephony/{provider}/status` | Telephony status webhooks |
| `POST PUB/whatsapp/{connectionId}` | WhatsApp inbound and delivery receipts |
| `GET /health/live`, `/health/ready` | Probes |

## 3. Size

The tables above name **274 distinct method + path pairs** (counted from this file; paths written as
`a|b` and `GET/POST` count once per method). Request/response schemas are written in `packages/contracts`
during Phase 5–7 and published as OpenAPI; this document is the inventory, not the contract.

## Permission catalogue

Format `resource.action`; scopes `own | team | business_unit | tenant`. System role defaults (editable per tenant):

| Permission | Owner | Admin | Manager | Executive | Viewer |
| --- | --- | --- | --- | --- | --- |
| dashboard.read, leads.read, contacts.read, calls.read, tasks.read, quotes.read, inbox.read, reports.read | tenant | tenant | business_unit | own | business_unit |
| leads.create / update / assign | tenant | tenant | business_unit | own | — |
| leads.delete, leads.merge, leads.import, leads.export | tenant | tenant | business_unit | — | — |
| tasks.create / update / delete | tenant | tenant | business_unit | own | — |
| calls.create / update, campaigns.manage | tenant | tenant | business_unit | own (calls) | — |
| inbox.reply / manage | tenant | tenant | business_unit | own | — |
| quotes.create / update / send | tenant | tenant | business_unit | own | — |
| quotes.approve (owner required at or above threshold) | tenant | tenant | — | — | — |
| prices.manage / templates.manage | tenant | tenant | business_unit | — | — |
| prices.approve / templates.approve | tenant | tenant | — | — | — |
| bookings.*, payments.create | tenant | tenant | business_unit | own | — |
| inventory.manage, visits.manage, team.manage | tenant | tenant | business_unit | visits own | — |
| marketing.*, integrations.manage, automation.manage, agents.manage, voice.manage, research.manage, knowledge.manage | tenant | tenant | business_unit | — | — |
| intelligence.read / manage | tenant | tenant | business_unit | own read | business_unit read |
| assistant.use | tenant | tenant | business_unit | own | own |
| assistant.owner | tenant | tenant | — | — | — |
| settings.manage | tenant | tenant | — | — | — |
| members.manage, roles.manage, billing.manage, security.manage, audit.read | tenant | tenant | — | — | — |
| customers.cross_unit.read | tenant | tenant | — | — | — |

This reproduces today's UI behaviour (Viewer read-only; Owner/Admin approve and configure; Agent/Viewer cannot
see automation, agents, marketing) and makes it enforceable server-side.
