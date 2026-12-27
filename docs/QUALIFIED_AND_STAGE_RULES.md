# Qualified count and closing-stage rules (sample workspaces)

Code: `src/report-figures.ts` (qualified) and `src/domain-rules.ts` (closing stage). Signed-in records are not checked
in the browser: the backend has to enforce the same rules.

## Qualified

A record is qualified when any of these is true:

1. it is at the domain's final stage;
2. its saved qualification says **Qualified**;
3. it has **no** saved qualification and is at or past a stage named "Qualified" (only Sales & services has one).

A saved "Disqualified", "Follow-up required" or "Manual review" overrides rule 3. Used by Home, Analytics (funnel and
export), the Qualification "Qualified" tab and the assistant's lead summary. Real estate keeps its earlier rule.

## Before the final stage

New records start at the first stage. Moving to the final stage, from any screen, needs:

| Domain | Final stage | Needs | Choice made here, to confirm with the business |
|---|---|---|---|
| Sales & services | Won | Qualification saved as Qualified | No quotation approval is required |
| Loans | Disbursed | Has been through Eligibility check, Documents pending, Sent to lender, Sanctioned | Entering "Documents pending" counts as the documents step; no file check exists |
| Admissions | Admitted | A **Paid** payment on a booking of this record | Any paid amount counts; full fee is not checked |
| Hospital | Treatment started | Has been through Visited, and an Owner or Admin approval | "Visited" is taken as the assessment; the approval tick box is new |
| Interiors | Signed | Has been through Proposal, and an Accepted quotation | Acceptance outside a quotation cannot be recorded |

Sample records are taken to have passed the stages before the one they were seeded in. Records already at a final
stage are left as they are.
