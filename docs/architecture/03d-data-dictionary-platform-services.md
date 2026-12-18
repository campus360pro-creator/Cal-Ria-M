# Data dictionary · part 4 — marketing, integrations, automation, research, knowledge, assistant, files, infrastructure

> **Revalidated 18 Dec 2026.** This document is part of the baseline. Items changed by the revalidation are marked inline with their register id; see the [corrections register](12-corrections-register.md) and [database audit](09-database-audit.md). Where this page and the audit disagree, the audit wins.

Schema `app` unless noted; **T** and forced RLS on every table. Conventions: [part 1](03-data-dictionary.md).

## Marketing and integrations

### 96. marketing_campaigns
**T B K A V S**. `name`, `source_id → lead_sources`, `status check in (planned, active, completed)`, `start_date`,
`end_date`, `spend_paise ≥ 0`, `reported_leads int`, `reported_qualified int ≤ reported_leads`,
`reported_conversions int ≤ reported_qualified` (current validation), `connection_id → integration_connections null`,
`external_campaign_id text`. Analytics compares reported numbers with attributed leads (`leads.marketing_campaign_id`).

### 97. integration_connections — every connector screen
> **Revised (C-13)** — `secret_ref` → `credential_ciphertext`, `credential_key_id`, `credential_last4` (AES-GCM, voice-ai pattern). Add voice-ai `webhook_endpoints`, `webhook_deliveries`, `api_keys`.
**T K A V S**
| Column | Type | Null | Constraints | Meaning / UI |
| --- | --- | --- | --- | --- |
| business_unit_id | uuid | yes | → business_units | Null = tenant-wide (Administration → Integrations) |
| provider | text | no | check in (meta_ads, google_ads, website_forms, property_portals, whatsapp_business, google_sheets, google_calendar, google_maps, telephony, n8n, custom_webhook, email_smtp) | Connector catalogue |
| label | text | no | | "Account or form label" |
| direction | text | no | check in (inbound, outbound, bidirectional) | Sync direction |
| status | text | no | check in (draft, disconnected, connected, error, revoked) | "Not connected" today |
| config | jsonb | no | default '{}' | Non-secret settings |
| secret_ref | text | yes | | Reference to the secret manager (never the secret) |
| field_mapping | jsonb | no | default '[]' | `source → destination` rows |
| webhook_secret_hash | text | yes | | Inbound signature verification |
| last_synced_at / last_error | | yes | | |

`org_policies.allow_integrations = false` blocks `connected`.

### 98. integration_runs — mapping tests and syncs
**T K**. `connection_id →`, `kind check in (mapping_test, sync, webhook_test)`, `result check in (passed, failed)`,
`detail text`, `run_by`, `run_at`. Keeps last 25 per connection in the UI; table retains by policy.

### 99. inbound_events — webhook inbox (idempotency)
**T K**. `connection_id →`, `external_event_id text`, `received_at`, `payload jsonb` (encrypted column or object-storage
pointer for large bodies), `status check in (received, processed, duplicate, failed)`, `result_lead_id → null`,
`error text`. Unique (connection_id, external_event_id). The capture-lead flow writes here first.

## Automation

### 100. automation_rules — real-estate journey rules and other response rules
**T B K A V S**. `key text` (new_lead_acknowledgement, incomplete_qualification, property_recommendations,
no_response_48h, site_visit_confirmation, site_visit_reminder, missed_site_visit, post_visit_follow_up,
negotiation_follow_up, booking_reminder, payment_reminder), `name`, `trigger_event text`, `enabled bool`,
`channel text`, `message_template_id → null`, `message_text text`, `language`, `business_hours_start time`,
`business_hours_end time`, `max_attempts smallint 1–20`, `delay_seconds int` (0–60 for acknowledgement),
`require_consent bool`, `handover_text text`.

### 101–102. workflows, workflow_versions — Automation studio
> **Adopted from voice-ai** (same shape) + `business_unit_id`.
| Table | Columns |
| --- | --- |
| workflows (**T B K A V S**) | `name`, `status check in (draft, published)`, `enabled bool`, `published_version int`, `template_key text` |
| workflow_versions (**T K**) | `workflow_id →`, `version int`, `definition jsonb` (nodes: id, kind Trigger/Condition/Action/Delay/AI agent/Approval, label, config, position; edges: from, to, branch Always/Yes/No), `validation_error text`, `published_at`, `published_by`; immutable |

Editing a published workflow creates a new draft version (the UI already unpublishes on configuration change).

### 103–104. automation_runs, automation_run_steps
> **Renamed (C-02)** to voice-ai `workflow_runs`, `workflow_run_steps` (+ `rule_id`, `skip_reason`, `delay_seconds`).
| Table | Columns |
| --- | --- |
| automation_runs (**T B K**) | `rule_id → null`, `workflow_id → null`, `workflow_version int`, `mode check in (test, live)`, `trigger_event_id uuid` (outbox id), `subject_type`, `subject_id` (lead), `status check in (running, passed, awaiting_approval, skipped, failed)`, `skip_reason text` (consent missing, opted out, responded, attempt limit, outside hours), `delay_seconds int`, `started_at`, `finished_at`, `detail text` |
| automation_run_steps (**T K**) | `run_id →`, `node_id text`, `kind`, `status`, `detail`, `occurred_at` |

## Intelligence and research

### 105–106. research_jobs, research_results
| Table | Columns |
| --- | --- |
| research_jobs (**T B K A S**) | `name`, `url text` (https only), `query text`, `objective check in (…7 values)`, `source_type`, `fields text[]` (≥ 1), `schedule check in (manual, weekly, monthly)`, `status check in (draft, running, completed, failed)`, `last_run_at` |
| research_results (**T K**) | `job_id →`, `run_at`, `data jsonb`, `confidence numeric(5,2)`, `reference_url`, `matched_account_id → null`, `imported_lead_id → null`, `imported_at` |

## Knowledge, assistant and AI configuration

### 107–108. knowledge_collections, knowledge_sources
> **Renamed (C-02)** to voice-ai `knowledge_bases`, `knowledge_sources`, `knowledge_chunks` (+ `business_unit_id`, `access`).
| Table | Columns |
| --- | --- |
| knowledge_collections (**T B K A S**) | `name` unique per unit ("Business playbook", "Customer FAQs") |
| knowledge_sources (**T B K A V S**) | `collection_id →`, `title`, `kind check in (text, faq, website, document)`, `content text`, `url text`, `file_id → files`, `access check in (all_agents, support_only, private)`, `status check in (pending, processing, indexed, failed)`, `indexed_at`, `index_version int` |

Reserved for the AI phase (not created now): `knowledge_chunks (source_id, chunk_no, text, embedding vector(…), token_count)`.
"Business memory" is a read model over active templates, approved prices, reviewed quotations and knowledge sources.

### 109–110. ai_agents, ai_agent_runs — Agent studio
> **Renamed (C-14)** to `assistant_agents`, `assistant_agent_runs` — distinct from voice-ai voice `agents`.
| Table | Columns |
| --- | --- |
| ai_agents (**T B K A V S**) | `name`, `description`, `instructions text`, `model_profile text` (balanced/fast/detailed, resolved by the AI service), `knowledge_collection_ids uuid[]`, `tools text[]`, `allowed_actions text[]`, `record_permission check in (own_records, assigned_records, workspace_records, none)`, `trigger check in (manual, new_lead, stage_changed, new_message)`, `requires_approval bool default true`, `active bool` |
| ai_agent_runs (**T K**) | `agent_id →`, `mode check in (playground, live)`, `input text`, `output text`, `status check in (preview_only, completed, disabled, failed)`, `correlation_id`, `usage jsonb`, `created_by`, `created_at` |

### 111–112. assistant_threads, assistant_messages — Copilot and WhatsApp owner assistant
| Table | Columns |
| --- | --- |
| assistant_threads (**T B K A**) | `membership_id →`, `kind check in (copilot, owner_whatsapp)`, `title`, `context_type`, `context_id` (open record) |
| assistant_messages (**T K**) | `thread_id →`, `role check in (user, assistant)`, `content text`, `evidence text`, `sources jsonb` (record references the user can access), `chart jsonb`, `attachment_file_id → null`, `created_at` |

### 113. action_proposals — human-approved AI actions
**T B K A**. `origin check in (copilot, owner_assistant, ai_agent, automation)`, `message_id → assistant_messages null`,
`action_type check in (create_task, create_quote_draft, schedule_callback, assign_lead, …)`, `payload jsonb`,
`status check in (pending, approved, rejected, expired, executed, failed)`, `decided_by`, `decided_at`,
`result_type`, `result_id`, `idempotency_key text unique`. Approval checks role + module enabled + referenced record
still visible (current UI rules), then executes inside the same transaction.

### 114. owner_assistant_accounts
**T K A V**. `membership_id →` unique, `phone_e164`, `verified_at`, `permissions check in (read_summaries,
read_and_create_tasks)`, `enabled bool`, `connection_id → integration_connections null` (WhatsApp Business).

## Files

### 115. files
**T K A**
| Column | Type | Null | Constraints | Meaning |
| --- | --- | --- | --- | --- |
| business_unit_id | uuid | yes | | |
| purpose | text | no | check in (lead_document, task_attachment, message_attachment, logo, quote_sample, quote_export, receipt, property_media, floor_plan, brochure, knowledge_document, voice_note, call_recording, import_csv, export_csv) | |
| storage_key | text | no | unique | `{tenant}/{purpose}/{uuid}` |
| original_name | text | no | | |
| mime_type | text | no | allow-list per purpose | |
| size_bytes | bigint | no | ≤ per-purpose limit (logo 512 KB, samples 15 MB, uploads 10 MB) | |
| sha256 | text | yes | | Dedupe, integrity |
| status | text | no | check in (pending_upload, uploaded, quarantined, available, deleted) | |
| scan_status | text | no | check in (pending, clean, infected, skipped) | Virus scan job |
| expires_at | timestamptz | yes | | Temporary exports |

### 116. file_attachments
**T K**. `file_id →`, `entity_type`, `entity_id`, `label`, `created_by`, `created_at`; index (org_id, entity_type,
entity_id). The lead Documents tab, task attachments and inbox attachments list through it.

## Notifications, metering, audit and infrastructure

### 117. notifications
**T K**. `membership_id →`, `business_unit_id null`, `type`, `title`, `body`, `link text` (hash route today),
`read_at`, `created_at`. Index (org_id, membership_id, created_at desc) where read_at is null. "Mark all read" = one update.

### 118. usage_events — metering (partitioned monthly)
> **Merged (C-02)** with voice-ai `usage_events` (adds call_id, provider, model, unit_cost_paise).
**T**, PK `(id, occurred_at)`. `business_unit_id`, `metric check in (calling_minutes, telephony_calls,
quotation_versions, whatsapp_messages, ai_requests, documents_processed, storage_mb)`, `quantity numeric(14,3)`,
`unit`, `source_type`, `source_id`, `occurred_at`, `idempotency_key text`. Subscription screen sums it; demo counts are
never mixed with real metering.

### 119. audit.audit_log — immutable audit trail (partitioned monthly)
> **Implemented in voice-ai** (`public.audit_log`); add `business_unit_id`, `actor_type`, `user_agent`; FK rule C-08.
PK `(id, occurred_at)`. `org_id null` (platform events), `business_unit_id`, `actor_type check in (member, platform_staff,
customer, system, service)`, `actor_id`, `action text` (`lead.updated`, `role.permission_granted` …),
`entity_type`, `entity_id`, `changes jsonb` (field-level before/after, secrets redacted), `request_id`, `ip inet`,
`user_agent`, `occurred_at`. Grants: insert + select only; RLS by tenant. Administration → Audit log and Platform →
System activity read it.

### 120. outbox_events
**T K**. `aggregate_type`, `aggregate_id`, `event_type`, `payload jsonb`, `occurred_at`, `published_at`, `attempts int`,
`last_error`. Partial index `(occurred_at) where published_at is null`. Published rows pruned after 7 days.

### 121. idempotency_keys
PK `(org_id, key)`. `membership_id`, `request_fingerprint text`, `status_code int`, `response jsonb`,
`created_at`, `expires_at` (24 h). Used by POSTs that create or transition records (quote transitions, payments,
handover, imports, portal responses, action approvals).

### Reserved (not created in the first migration sets)
`custom_object_records`, `knowledge_chunks`, `ai_service_sessions`, `payment_gateway_events`, `calendar_sync_events` —
created with the feature that uses them.
