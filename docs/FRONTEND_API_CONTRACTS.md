# Frontend integration contracts

The application uses strict TypeScript. `src/crm.ts` provides `TenantScope` and the core CRM service. `src/business/contracts.ts` defines request and response shapes for qualification, calls, quote generation, template extraction, pricing, revisions, delivery, acceptance, operations, knowledge, owner assistance, usage and policy.

> **Quotations are live (23 December 2026).** For signed-in workspaces the quotation, price list, supplier catalogue and file routes are real and documented by the backend OpenAPI (`/v1/docs`). Types come from `npm run gen:api` (`src/api/schema.d.ts`); the adapters are `src/api/{quotations,catalogues,stored-files}.ts`. The quotation and price book rows below describe the demo adapter and the original proposal.

> **The calling agent is live for tests (23 December 2026).** Signed-in Calls and Voice agent pages use `src/api/voice.ts` and the `/voice` routes. A test call goes: start (our API) → single-use address (our API, asked for by `@sarvam/voice-agents-sdk`) → audio straight between browser and Sarvam → save and review (our API). The Sarvam key is never in the browser. The Calls row below describes the demo adapter.

| Workflow | Proposed operation and constraints |
| --- | --- |
| Qualification | Save a disposition against a lead with question answers, evidence and next action. Validate against a versioned tenant questionnaire. |
| Calls | Create a consented call job and return language, outcome, timestamps, transcript references and evidence. Enforce consent server-side at execution. |
| Quotations | Write immutable material versions with expected-version concurrency. Preserve template and price source snapshots. |
| Financial totals | Calculate from verified quantities, net rates, discount and tax settings. The mock rounds INR to two decimals per line. Backend must use decimal or integer minor-unit arithmetic and jurisdiction-specific tax validation. |
| Approval | Submit a version, apply role and amount policy, and append an audit event. Every changed version requires re-approval before delivery. |
| Delivery | Issue an expiring recipient-scoped token for the approved version. Record viewed and response events idempotently. |
| Handover | Commit project, tasks, reminders and related record events in one transaction. Use quotation/version idempotency keys. |
| Price books | Return tenant-scoped price items, approval state, source, effective date and version. Stage imports before committing changes. |
| Business memory | Return source, owner, ACL, status and version with retrieval results. Apply access policy before retrieving content. |
| Policy and billing | Persist approval caps, retention, session limits, terms and entitlement configuration under audited server authorization. Report real metering separately from demo counts. |

The primary adapters live in `src/business/model.ts`. `WorkspaceData.extra.business` stores typed browser fixtures, while existing operations remain under `extra.ops`. The mock portal and demo role checks are local workflow demonstrations.
