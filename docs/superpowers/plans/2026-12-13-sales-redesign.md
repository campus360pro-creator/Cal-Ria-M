# Sales redesign plan

> Execute natively, task by task. Branch: `sales-redesign` (from deployed `main`).

**Goal:** Sales becomes Leads, Quotations, Customers. Stage moves ask for outcome and next action. Quotations get an overview with charts and a 3-step create flow with 10 branded templates.

**Spec:** the approved short design in the conversation (2026-12-13).

## Global constraints
- BoardUI tokens/components, `cx()`, no raw palette. AI is labelled "Simulated". Nothing pushed.

## Review focus
- Stage move cancelled leaves the lead where it was (board card snaps back).
- Bulk stage change asks once, not per lead.
- Viewer role cannot move leads.
- Quote created for a lead with no email/company still opens the composer.

## Tasks
1. Navigation: Sales = Leads, Quotations, Customers (People/Companies switch). Test: nav buttons present, Pipelines/Qualification gone.
2. `StageMoveDialog` in `src/records.tsx`: Manual/Auto tabs, required outcome + next action, suggestion chips from last call/note, Auto proposes a stage and moves only on Confirm. Test: drag/select stage -> dialog; cancel keeps stage; confirm saves activity + next action.
3. `src/business/quote-insights.tsx`: KPI tiles, status bars, needs-attention list; replaces Overview metric stack.
4. `src/business/quote-templates.ts` (10 templates) + `QuoteStart` (customer -> template with name/logo -> review/composer). Test: create flow reaches composer with chosen template.
5. Update specs, screenshots, commit locally.
