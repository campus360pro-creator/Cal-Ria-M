# Implementation progress

| Area | Demonstrable |
| --- | --- |
| Shell | One labeled primary sidebar, workspace and organisation switching, command palette, quick create, notifications, recent records, favourites, theme, Copilot and a presenter guide |
| Core CRM | Dashboard filters and reports, lead table/list/board, changes across pipeline and lead views, lead detail, custom fields, saved filters and CSV import/export |
| Operations | Contacts, companies, tasks/calendar, catalogue, quotations, bookings, payment records, inbox, campaigns and analytics |
| AI studios | Verification and merge review, research extraction, approval-based Copilot changes, agent configuration, call transcript, workflow editor and knowledge sources |
| Settings | Industry selection, lead form/pipeline configuration, module management, widget configuration, mock auth and onboarding, organisation and platform administration |

## Remaining product work

- Leads and deals share a prototype lifecycle. Separate deal entities, multi-pipeline management, close dates and lost reasons need a complete domain workflow.
- Custom objects, relationships and role policies are configurable drafts. Generic record screens and server enforcement remain open.
- Add complete per-industry fixtures and operational models, including property inventory, education fee policies and recruitment stages tied to open roles.
- Extend research scheduling, knowledge processing, voice media, agent execution, attachment storage, and automated follow-up recurrence beyond local simulation.
- Broaden cross-module relations and analytics beyond the seeded examples. Add server pagination and exports with complete import field mapping.

## Business Management milestone

- Reorganised navigation by business pillar and extended the dashboard with quick actions, approvals, quote value and operational priorities.
- Implemented qualification, multilingual calling simulation, quote intake/editor, price-book review, template designer, immutable revisions, approvals, local portal and operational handover.
- Connected accepted versions to projects and delivery/payment reminder tasks. Added owner-assistant previews, approved source directory, subscription/usage and policy controls.
- Extended onboarding and the shared industry registry while retaining the old quotation editor and other existing workspaces.
- Added two end-to-end journeys and durable integration boundaries for backend and AI work.

See [requirement coverage](REQUIREMENT_COVERAGE.md) for incomplete areas, [routes](ROUTE_MAP.md) for entrypoints, and [frontend contracts](FRONTEND_API_CONTRACTS.md) for backend handover.

## Real Estate milestone

Added a tenant-scoped real estate workspace and an end-to-end property sales workflow. Inventory availability, linked cost sheet acceptance, holds, bookings, payments and lead closure share local state. The new workspace preserves the universal CRM and quotation engine. See [real estate routes, limits and backend handover](REAL_ESTATE_WORKSPACE.md).

## Product UX refinement

- Removed duplicate global module navigation and duplicate sidebar entries for the real-estate dashboard and legacy quotation page.
- Changed shared colors to warm neutral/forest green and simplified the global shell. Real-estate overview now gives priority to enquiries, qualification, visits, booking stage and closed sales, followed by a manager queue, funnel, schedule, portfolio, source, agent and automation views.
- Seeded real-estate source, qualification, simulated conversation, call and site-visit examples against the same CRM leads. The real workspace also has pending and accepted unit-linked cost-sheet examples.
- Added a restartable presenter guide, a real-estate data reset control, UX findings, product walkthrough and team script.
- Fresh checks: strict typecheck and lint passed. The isolated production build passed. A browser run and final screenshots are in progress; see [QA report](QA_REPORT.md) for final results and limits.

## Live quotations and supplier catalogues (23 December 2026)

- Signed-in workspaces read and save quotations through the backend API: versions, approval, price list and supplier price catalogues with review. The demo still uses browser data.
- The quotation is edited on the document itself, with six themes, customer-type pricing, and a one-time setup for business details, logo, footer and watermark. PDF and Word export follow the same layout.
- Typed, voice and photo requests become a proposed change that a person confirms; nothing is saved or sent automatically.
- Not yet done: real file storage bucket, checks with real supplier price lists, opening the Word export in Microsoft Word.

## Calling agent (23 December 2026)

- For signed-in workspaces the Calls and Voice agent pages open the calling agent: setup, its own knowledge from files, photos or text, live test calls in the browser, reply times, and a review that lists what the knowledge is missing. The demo keeps the simulator.
- `src/business/voice-{desk,setup,knowledge,review,session,timing}` and `src/api/voice.ts`; audio through `@sarvam/voice-agents-sdk`, straight between browser and Sarvam.
- Not yet done: a call with the real service (the agent has to be created at Sarvam), phone numbers, calls to customers.

## Quotation designs and rules (24 December 2026)

- Five template designs, business rules, file intake and editor fixes (commit `0de9b74`). Pricing tests pass; the screens were not tried signed in.
- Lead page: the Save note button is now disabled while the note is empty, and the `isDisabled` console error is gone (BUG-027).
- Signed in, Calls opens the voice agent page; the call desk, history and campaign tabs still run only in the demo.
- Sign-in opens a workspace that has a business unit; the profile menu switches workspaces; an empty workspace says so instead of showing sample data; the signed-out home says it shows sample data (BUG-029).
- 24 Dec manual pass fixes: company dropdown on New contact (BUG-030); read-only stage on Edit enquiry (BUG-031); list footer count (BUG-035); module switches, custom fields, message templates, display name and regional format are saved on the server and loaded back (BUG-033); Administration audit log reads `GET /v1/audit` (BUG-034); wording and tab titles (BUG-038); new-quotation page fits a phone (BUG-042). Store-write guard in `useUnitSettingsSync` (nothing to apply, or not yet restored: no write). Browser suites: 69 of 71 pass; BUG-040 and BUG-041 were already failing.

## Catalogue, bookings, payments and delivery (24 December 2026)

- Four more screens read and save through the API for every business type: Catalogue (`catalog`), Bookings (`bookings`), Payments (`payments`) and Delivery (`projects`), now in `CONNECTED_PAGES`. The first three reuse the People/Companies/Tasks screen (`src/api/ops.ts`, `src/modules.tsx`); Delivery is new (`src/api/projects.ts`, `src/business/projects-live.tsx`).
- Rupee amounts on screen are whole paise on the server; the booking list shows the balance the server computed; a payment above the outstanding balance and deleting a booking that has payments come back as readable errors.
- Delivery can create a project from an accepted quotation (the handover). The quotation page itself still has no handover button when signed in, and no follow-up tasks are created.
- BUG-040 (menu closed itself right after opening on a scrolled page) fixed in `components/base/dropdown/dropdown.tsx`; BUG-041 was a test that scanned while a button faded (waits now). Browser suites on the new build: all 71 of the earlier set pass.

## Analytics, business memory and dashboard activity (24 December 2026)

- Signed in, three more screens read the API: the Overview "Recent activity" card (newest entries across all leads), Analytics (`analytics`) and Business memory (`memory`), now in `CONNECTED_PAGES`. Demo mode keeps its local data.
- Analytics shows new leads against the previous period, open pipeline, won value, win rate, open and overdue tasks, quotations and accepted value, a breakdown by source, stage, team or communication, a lead funnel, and a CSV export. Periods are 7, 30, 90 days and 12 months. Campaign spend and cost per lead are not shown until campaigns are connected; Marketing is unchanged and local.
- Business memory searches knowledge in use, approved prices, approved catalogues and reviewed quotations by keyword, with a source type filter, and says when the role cannot read a type.
- New files: `src/api/insights.ts`, `src/analytics-live.tsx`, `src/business/memory-live.tsx`, `tests/insights-live.spec.ts`. Checks: `tsc` clean, lint 0 errors, browser suites 71 of 71 in demo mode (run without the test API up; with it up, two sign-up demos take the real path and fail), `insights-live.spec.ts` passes on the isolated test database.
