# Data dictionary · part 2 — CRM, qualification, scheduling, calling, communications

> **Revalidated 18 Dec 2026.** This document is part of the baseline. Items changed by the revalidation are marked inline with their register id; see the [corrections register](12-corrections-register.md) and [database audit](09-database-audit.md). Where this page and the audit disagree, the audit wins.

All tables are in schema `app`, carry **T** (tenant) and are covered by forced RLS. Conventions: see
[part 1](03-data-dictionary.md).

## CRM core

### 47. parties — the same person across business units
> **Dropped (C-05).**
**T K A**. `primary_phone_e164 text`, `primary_email citext`; partial unique (org_id, primary_phone_e164) and
(org_id, primary_email). Created/linked by the dedupe service when a contact is saved. Only users with
`customers.cross_unit.read` can traverse it (decision D3).

### 48. contacts — People (Customers → People)
> **Revised (C-05)** — contacts are org-wide (unique `(org_id, phone_e164)`, voice-ai design); owner, account, relation, job title, tags, custom fields and notes move to the new `contact_business_units` link table.
**T B K A V S**
| Column | Type | Null | Default | Constraints / index | Meaning / UI |
| --- | --- | --- | --- | --- | --- |
| party_id | uuid | yes | | → parties | Cross-unit identity |
| account_id | uuid | yes | | → accounts (same unit) | Company |
| full_name | text | no | | length 1–200; trigram GIN | Lead form "Name" |
| email | citext | yes | | index (org_id, business_unit_id, email) | |
| phone_e164 | text | yes | | index (org_id, business_unit_id, phone_e164); check E.164 | Normalised 10-digit Indian numbers |
| alternate_phone_e164 | text | yes | | | |
| job_title / relation | text | yes | | | "Relationship" (Primary contact) |
| preferred_language | text | yes | | | Call language default |
| city / locality | text | yes | | | |
| owner_user_id | uuid | yes | | → memberships | Contact owner |
| verification_status | text | no | 'unverified' | check in (unverified, verified, failed) | Lead intelligence |
| verified_at / verified_by | timestamptz / uuid | yes | | | |
| custom_fields | jsonb | no | '{}' | GIN jsonb_path_ops; validated against field_definitions(entity_type='contact') | |
| tags | text[] | no | '{}' | GIN | |
| notes | text | yes | | | |
| merged_into_id | uuid | yes | | → contacts | Set when merged; row kept for history |

Duplicate warning (lead form "Possible duplicate of …") = same unit and same phone or email.

### 49. accounts — Companies
**T B K A V S**. `name text` (unique per unit, lower, where not deleted; trigram GIN), `sector`, `city`, `website`,
`gstin`, `status check in (active, prospect, archived)`, `owner_user_id →`, `custom_fields jsonb`, `tags text[]`,
`notes`. Renaming an account no longer needs the prototype's cascade to contacts (FK instead of name match).

### 50. lead_sources
**T B K A S**. `name` unique per unit (Website, Referral, Google Ads, WhatsApp, Meta Ads, Walk-in, Meta Lead Ads,
Property portals, Google Sheets, CSV import, Manual entry, Custom webhook, Research studio), `channel_type text`,
`active bool`. Seeded per business type.

### 51. leads — enquiries and opportunities (Leads, Deals board, Calls queue)
**T B K A V S**
| Column | Type | Null | Default | Constraints / index | Meaning / UI |
| --- | --- | --- | --- | --- | --- |
| number | text | yes | | unique per unit | Optional human number |
| contact_id | uuid | no | | → contacts (same unit) | The person |
| account_id | uuid | yes | | → accounts (same unit) | Company |
| title | text | yes | | | Requirement headline |
| pipeline_id | uuid | no | | → pipelines | |
| stage_id | uuid | no | | → pipeline_stages; must belong to pipeline (trigger) | Stage strip, board column |
| stage_entered_at | timestamptz | no | now() | | Time in stage |
| status | text | no | 'open' | check in (open, won, lost, on_hold); derived from stage category | |
| owner_user_id | uuid | yes | | → memberships; index (org_id, owner_user_id, status) | Owner / assignee |
| branch_id | uuid | yes | | → branches | |
| segment_id | uuid | yes | | → industry_template_segments | Sub-industry |
| source_id | uuid | yes | | → lead_sources | Source |
| marketing_campaign_id | uuid | yes | | → marketing_campaigns | Attribution |
| value_paise | bigint | no | 0 | ≥ 0 | "Value (INR)", pipeline value |
| expected_close_date | date | yes | | | |
| intent_score | smallint | no | 50 | 0–100 | Buying intent meter |
| risk_score | smallint | no | 0 | 0–100 | Fraud risk meter |
| priority | text | no | 'normal' | check in (low, normal, high) | High-priority queue |
| next_action | text | yes | | | "Next action" panel (from stage dialog) |
| next_action_due | date | yes | | | |
| lost_reason | text | yes | | | |
| won_at / lost_at | timestamptz | yes | | | |
| last_activity_at | timestamptz | yes | | index | Recent activity, call ranking |
| last_contacted_at | timestamptz | yes | | | "Never called" ranking |
| custom_fields | jsonb | no | '{}' | GIN | Industry fields (Preferred locality, Course preference…) |
| tags | text[] | no | '{}' | GIN | |
| created_via | text | no | 'manual' | check in (manual, import, capture, webhook, research, api, assistant) | |

Indexes: `(org_id, business_unit_id, stage_id, created_at desc)`, `(org_id, business_unit_id, created_at desc)`,
`(org_id, business_unit_id, intent_score desc) where status='open'`.

### 52. lead_stage_history — the stage dialog's outcome and next action
**T K**. `lead_id →`, `from_stage_id`, `to_stage_id`, `outcome text not null`, `next_action text not null`,
`mode text check in (manual, suggested)`, `suggestion_source text` (latest call, latest note, standard),
`changed_by →`, `changed_at`. Index (org_id, lead_id, changed_at desc). Feeds real conversion analytics
(the Copilot already notes that snapshot counts are not conversion).

### 53. lead_assignment_history
**T K**. `lead_id →`, `from_user_id`, `to_user_id`, `reason text check in (round_robin, workload,
project, location, language, manual, import, rule)`, `assigned_by`, `assigned_at`.

### 54. lead_attribution — capture details (Property lead inbox)
**T**, PK `(org_id, lead_id)`. `source_detail text`, `campaign_name`, `ad_set`, `ad`, `utm jsonb`,
`landing_page text`, `interest_project_id → property_projects null`, `connection_id → integration_connections null`,
`inbound_event_id → inbound_events null`, `external_lead_id text`, `first_response_at timestamptz`,
`first_response_seconds int` (dashboard "Average first response").

### 55. activities — timeline
**T B K**. `lead_id → null`, `contact_id → null`, `account_id → null` (check at least one), `type text check in
(note, call, email, whatsapp, sms, follow_up_scheduled, follow_up_done, stage_change, assignment, document,
qualification, quote, visit, booking, payment, system)`, `subject text`, `body text`, `actor_user_id → null`,
`actor_type text check in (member, customer, system, ai)`, `occurred_at timestamptz`, `related_type text`,
`related_id uuid`, `metadata jsonb`, `search tsvector generated`. Index `(org_id, lead_id, occurred_at desc)`.
Partitioning candidate (see design §8). Timeline filters map to `type`.

### 56. contact_consents
**T K A**. `contact_id →`, `channel text check in (whatsapp, sms, email, voice_call, ai_call)`, `purpose text`
(marketing, service, transactional), `status text check in (granted, withdrawn, opted_out)`, `source text`
(form, call, whatsapp, manual, import), `evidence text`, `captured_by → null`, `captured_at`, `withdrawn_at`.
Partial unique (org_id, contact_id, channel, purpose) where status = 'granted'. Every outbound call and message
checks it (consent gates in call desk, campaigns, rules).

### 57. verification_checks
**T K**. `lead_id →`, `check_type text check in (email_format, phone_format, disposable_email, duplicate, manual_override)`,
`result text check in (pass, fail, warn)`, `score_delta smallint`, `evidence jsonb`, `reason text` (override reason),
`run_by`, `run_at`. Lead intelligence → "Run contact checks", "Mark verified/unverified".

### 58. duplicate_reviews
**T B K A**. `entity_type text`, `record_a_id uuid`, `record_b_id uuid` (stored ordered a < b), `status text check in
(pending, merged, dismissed)`, `decided_by`, `decided_at`, `merge_summary jsonb`. Unique (org_id, entity_type,
record_a_id, record_b_id).

### 59–60. import_jobs, export_jobs
> **Revised (C-23)** — merged with voice-ai `imports`.
**T B K A**. `entity_type`, `file_id → files`, `status text check in (uploaded, previewed, running, completed, failed)`,
`mapping jsonb`, `total_rows`, `created_rows`, `skipped_rows`, `error_rows`, `errors_file_id`, `started_at`,
`finished_at`. Exports: `filters jsonb`, `columns text[]`, `result_file_id`, `expires_at`. Small exports (< 5 000 rows,
the UI's CSV buttons) stream synchronously and only write an audit entry.

## Qualification

### 61. lead_qualifications
**T B K A V**. `lead_id →` unique, `question_set_id →`, `answers jsonb not null` ({question_id: text}),
`status text check in (qualified, follow_up_required, disqualified, manual_review)`, `evidence text`,
`next_action text`. Check (service): `qualified` requires every required question answered. History via
`activities(type=qualification)` and audit.

## Scheduling

### 62. tasks — tasks, follow-ups, appointments, calendar
**T B K A V S**
| Column | Type | Null | Default | Constraints / index | Meaning / UI |
| --- | --- | --- | --- | --- | --- |
| type | text | no | 'task' | check in (task, follow_up, appointment, callback, site_visit) | "Type" |
| title | text | no | | | Task name |
| notes | text | yes | | | |
| owner_user_id | uuid | no | | → memberships | "Employee" / owner |
| status | text | no | 'open' | check in (open, done, cancelled) | |
| priority | text | no | 'normal' | check in (low, normal, high) | |
| due_date | date | no | | | Calendar day |
| starts_at / ends_at | timestamptz | yes | | ends ≥ starts | Appointment time |
| location | text | yes | | | |
| lead_id / contact_id | uuid | yes | | → leads / contacts | "Customer" |
| project_id / quote_id / site_visit_id / call_id | uuid | yes | | → | Origin links |
| recurrence | text | no | 'once' | check in (once, daily, weekly, monthly) | Next occurrence created on completion (as today) |
| series_id | uuid | yes | | → tasks | Recurrence chain |
| reminder | text | no | 'on_due_date' | check in (none, on_due_date, minutes_30_before, day_before) | |
| source | text | no | 'manual' | check in (manual, follow_up_form, handover, qualification, call, copilot, owner_assistant, automation, visit) | |
| completed_at / completed_by | | yes | | | |

Partial index `(org_id, business_unit_id, owner_user_id, due_date) where status='open'` (Today, overdue).

### 63. task_reminders
**T K**. `task_id →`, `remind_at timestamptz`, `channel text check in (in_app, email, whatsapp, push)`,
`status text check in (scheduled, sent, cancelled, failed)`, `job_id text`. Re-created when the task date changes.

## Calling

### 64. calls
> **Replaced (C-02, C-18)** by voice-ai `calls` (+ events, utterances, metrics, analysis, extracted fields, transfers, notes, recordings) with `business_unit_id` and `lead_id` added. The columns below document the Cal-Ria-M mapping only.
**T B K A**
| Column | Type | Null | Default | Constraints | Meaning / UI |
| --- | --- | --- | --- | --- | --- |
| lead_id / contact_id | uuid | no / yes | | → | Customer |
| direction | text | no | | check in (outbound, inbound) | |
| mode | text | no | | check in (ai_agent, human, simulated) | "Simulated call" badge today |
| voice_agent_id / campaign_id / campaign_member_id | uuid | yes | | → | |
| handled_by_user_id | uuid | yes | | → | Human caller / take-over |
| language | text | no | | check in (English, Hindi, Telugu, Mixed, …) | Language chips |
| consent_id | uuid | yes | | → contact_consents; required for outbound | Consent checkbox |
| status | text | no | 'queued' | check in (queued, ringing, in_progress, completed, failed, cancelled) | Live call states |
| outcome | text | yes | | check in (connected, missed, callback_requested, busy, failed, voicemail) | Disposition |
| started_at / answered_at / ended_at | timestamptz | yes | | | |
| duration_seconds | int | no | 0 | ≥ 0 | |
| from_number / to_number | text | yes | | | |
| summary / requirements / objections / notes | text | yes | | | Call page summary, "After this call" |
| callback_at | date | yes | | | Callback |
| recording_file_id | uuid | yes | | → files | |
| provider / provider_call_id | text | yes | | unique (provider, provider_call_id) | Idempotent webhooks |
| correlation_id / ai_session_id | text | yes | | | AI service boundary |

### 65. call_transcript_segments
> **Replaced (C-02)** by voice-ai `call_utterances`.
**T K**. `call_id →`, `offset_ms int`, `speaker text check in (agent, customer, ai_agent, system)`, `text text`,
`language text`, `confidence numeric(4,3)`. Index (org_id, call_id, offset_ms). Purged by retention policy.

### 66–67. call_campaigns, call_campaign_members
> **Replaced (C-02)** by voice-ai `campaigns`, `campaign_contacts` (+ `business_unit_id`, `lead_id`, `agent_overrides` — C-15).
| Table | Columns |
| --- | --- |
| call_campaigns (**T B K A V S**) | `name`, `voice_agent_id →`, `language`, `scheduled_at`, `script text`, `questions text`, `retry_limit smallint 0–5`, `handover_rule text`, `status check in (draft, scheduled, running, paused, completed, cancelled)` |
| call_campaign_members (**T K**) | `campaign_id →`, `lead_id →`, `consent_id → null`, `status check in (pending, calling, done, failed, skipped_no_consent)`, `attempts smallint`, `last_call_id →`, `next_attempt_at`; unique (campaign_id, lead_id) |

### 68. voice_agents — Voice studio configuration
> **Replaced (C-02)** by voice-ai `agents`, `agent_versions`, `voice_profiles` (direction question C-16).
**T B K A V S**. `name`, `language`, `voice text`, `opening_script text`, `knowledge_collection_id → null`,
`inbound_enabled bool`, `outbound_enabled bool`, `consent_required bool`, `campaign_label text`,
`status check in (draft, active, paused)`, `runtime_config jsonb` (reserved for the AI service: model, STT/TTS ids).

### 69. call_handover_requests
> **Replaced (C-02)** by voice-ai `call_transfers`.
**T K A**. `call_id →`, `requested_by`, `status check in (requested, accepted, completed, declined)`,
`assigned_to_user_id →`, `resolved_at`.

## Communications (Inbox)

### 70. conversations
**T B K A V**. `contact_id →`, `lead_id → null`, `channel text check in (whatsapp, email, website_chat, sms, phone)`,
`connection_id → integration_connections null`, `status check in (open, resolved)`, `assignee_user_id →`,
`tags text[]`, `last_message_at timestamptz`, `last_message_preview text`, `external_thread_id text`.
Unique (org_id, business_unit_id, contact_id, channel) where status = 'open' (the UI reuses an existing thread).

### 71. messages
**T K**. `conversation_id →`, `direction text check in (inbound, outbound, internal_note)`, `body text`,
`template_id → message_templates null`, `attachment_file_ids uuid[]`, `status check in (queued, sent, delivered,
read, failed, simulated, received)`, `sent_by_user_id → null`, `sent_at`, `delivered_at`, `read_at`,
`provider_message_id text` (unique per provider), `error text`, `automation_run_id → null`. Index (org_id,
conversation_id, created_at).

### 72. conversation_reads
PK `(org_id, conversation_id, membership_id)`; `last_read_at`, `last_read_message_id`. Drives unread dots.
