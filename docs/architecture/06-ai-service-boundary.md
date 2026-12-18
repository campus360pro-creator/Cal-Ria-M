# Future Python AI service · integration boundary

> **Revalidated 18 Dec 2026.** This document is part of the baseline. Items changed by the revalidation are marked inline with their register id; see the [corrections register](12-corrections-register.md) and [database audit](09-database-audit.md). Where this page and the audit disagree, the audit wins.

Status: **Architecture only.** Nothing in this document is built before the Phase 9 readiness gate
(70–80 % of the non-AI backend implemented and verified). Existing provider-neutral contracts in
`src/business/contracts.ts` and `docs/AI_INTEGRATION_CONTRACTS.md` are the starting point.

## 1. Responsibilities

| NestJS (system of record) | Python FastAPI AI service |
| --- | --- |
| Tenants, users, permissions, consent, records, money, audit | Real-time voice orchestration (telephony media ↔ STT ↔ LLM ↔ TTS) |
| Decides **whether** a call/message/AI action may happen | Executes the AI work it was authorised to do |
| Creates call records, owns call states shown in the UI | Streams audio directly to speech providers (e.g. Sarvam) and LLMs |
| Persists transcripts, summaries, proposals after validation | Produces transcripts, summaries, extracted fields, proposals |
| Applies CRM changes only after policy and, where required, human approval | Never writes to PostgreSQL; never reads tables directly |

Audio frames and LLM tokens never pass through NestJS. NestJS sees lifecycle events, final transcript
segments (batched) and results.

## 2. Authentication between services

> **Revised (C-03)** — use voice-ai's design: API → voice service token; voice → API per-call HS256 token (org, call, allowed tools, expiry). No `service_clients` table. Event schemas already implemented in `voice-ai/packages/contracts/src/voice-internal.ts`.

- AI service → NestJS: `service_clients` key (argon2id-hashed) exchanged for a 5-minute JWT with scopes
  (`calls:write`, `transcripts:write`, `proposals:write`, `usage:write`, `context:read`) **and** a per-job
  grant (`org_id`, `business_unit_id`, `call_id` / `job_id`, expiry). Every internal endpoint checks that the
  grant matches the resource and runs inside that tenant's RLS context.
- NestJS → AI service: mTLS or signed requests (HMAC with rotating secret), `X-Correlation-Id`, idempotency key.
- Secrets for speech/LLM providers live only in the AI service's secret store; tenant-specific provider keys
  (if a tenant brings its own) are referenced by `integration_connections.secret_ref` and fetched by the AI
  service with its own credentials, never sent in job payloads.

## 3. Flows

### 3.1 Campaign initiates an AI call
1. User confirms campaign → `call_campaigns.status = scheduled`. Scheduler job picks due members.
2. For each member NestJS checks consent (`contact_consents` voice/ai_call granted, not opted out), calling hours,
   retry limit, plan entitlement and usage quota; creates `calls` (`queued`, `mode = ai_agent`) and an outbox
   event `call.requested`.
3. The calling processor POSTs `/v1/calls` to the AI service with `{callId, tenantId, unitId, correlationId,
   agentConfigRef, contextToken, toNumber, language, idempotencyKey}`.
4. AI service dials via the telephony provider and starts the media pipeline.

### 3.2 Call context (tenant and lead data)
The AI service calls `GET INT/ai/context/{callId}` with its grant. NestJS returns only what the voice agent's
configuration allows (`ai_agents.record_permission`): lead name, language, stage, qualification questions and
answers, approved knowledge excerpts, script, handover rules. No other records; no raw phone numbers of other
customers.

### 3.3 Call states
`POST INT/ai/calls/{id}/events` `{event: ringing|answered|in_progress|handover_requested|completed|failed,
occurredAt, providerCallId, sequence}` — idempotent on `(callId, sequence)`. NestJS updates `calls`, writes
activities and pushes UI updates (server-sent events) for the live call desk.

### 3.4 Transcripts and summaries
- Segments: `POST INT/ai/calls/{id}/transcript` batches `{offsetMs, speaker, text, language, confidence}`,
  deduplicated on `(callId, offsetMs, speaker)`.
- On completion: `{summary, requirements, objections, callbackDate, outcome, extractedAnswers}` →
  stored on `calls`; extracted qualification answers become an **action proposal**, not a direct write.

### 3.5 Lead suggestions
`POST INT/ai/proposals` `{originCallId, actionType: update_qualification|move_stage|schedule_callback|
create_quote_draft, payload, confidence, evidence}` → `action_proposals (pending)`. The UI shows them on the lead
and call page; a user (or a tenant policy for low-risk actions such as `schedule_callback`) approves; NestJS
executes through the normal service with full validation and audit.

### 3.6 Human handover
AI service emits `handover_requested` with reason. NestJS creates `call_handover_requests`, notifies available
agents (agent profiles: language, availability), and returns the accepting agent's bridge target. The UI
"Take over" button posts `POST U/calls/{id}/control {action:'take_over'}`, which NestJS forwards to the AI service.

### 3.7 Usage
`POST INT/usage` `{metric: calling_minutes|ai_requests|stt_seconds|tts_characters, quantity, sourceId,
idempotencyKey}` → `usage_events`. Billing reads only these rows.

### 3.8 Failure recovery
- NestJS → AI: BullMQ retries with exponential backoff; idempotency key per call prevents double dialling.
- AI → NestJS callbacks: AI service keeps a durable outbox and retries; NestJS treats duplicates as success.
- Watchdog job: calls stuck in `ringing/in_progress` beyond max duration are reconciled via
  `GET /v1/calls/{id}` on the AI service, then marked `failed` with reason.
- Circuit breaker on the AI service client; campaigns pause automatically when error rate exceeds the threshold.

### 3.9 Tenant-specific agent configuration
`voice_agents.runtime_config` and `ai_agents` rows are delivered as a signed, versioned **config reference**
(`agentConfigRef = {agentId, version}`); the AI service fetches it through `GET INT/ai/agents/{id}/versions/{v}`
with its grant and caches by version. Prompts never contain other tenants' data; knowledge retrieval runs against
tenant-filtered indexes owned by NestJS (Phase 10 adds `knowledge_chunks` with pgvector, queried by NestJS on the
AI service's behalf).

## 4. Event and webhook contracts (to be versioned in `packages/contracts/ai`)

| Contract | Direction | Key fields |
| --- | --- | --- |
| `CallStartRequest v1` | Nest → AI | callId, tenantId, unitId, toNumber, language, agentConfigRef, contextToken, correlationId, idempotencyKey |
| `CallEvent v1` | AI → Nest | callId, sequence, event, occurredAt, providerCallId, detail |
| `TranscriptBatch v1` | AI → Nest | callId, segments[] |
| `CallResult v1` | AI → Nest | callId, outcome, durationSeconds, summary, requirements, objections, callbackDate, recordingRef |
| `ActionProposal v1` | AI → Nest | origin, actionType, payload, evidence, confidence |
| `UsageEvent v1` | AI → Nest | metric, quantity, unit, sourceId, idempotencyKey |
| `DocumentJob v1` | Nest → AI | jobId, fileRefs (presigned GET, 10 min), purpose (template extraction, quote from image/voice) |
| `DocumentResult v1` | AI → Nest | jobId, extracted fields with source anchors, uncertainty; prices only as *pending* suggestions |

## 5. What the current phase builds for this boundary

Only: the `calls.mode/provider/correlation_id/ai_session_id` columns, `voice_agents.runtime_config`,
`action_proposals`, `usage_events`, `service_clients`, the internal route prefix and its auth guard (returning
501 until Phase 10), and the contract schemas above. No Python code, no provider SDKs.
