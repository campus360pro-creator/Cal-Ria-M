# Phase 0 · UI interaction inventory

How this was produced:

1. **Source reading** of every screen component (`src/**`, `app/**`), which is the only way to find conditional
   states (role, business type, record state, empty data).
2. **Automated crawl** (`docs/audit/tools/crawl.mjs`) of every route for all six seeded business types:
   full-page screenshot, list of every visible control, then each distinct control clicked once from fresh seed data
   and the result recorded (dialog, drawer, menu, view change, redirect, download). Per-type logs:
   [real estate](interactions/habitat.md) · [interiors](interactions/studio.md) · [education](interactions/academy.md) ·
   [healthcare](interactions/clinic.md) · [sales & services](interactions/hq.md) · [loans](interactions/lending.md).
3. **Existing Playwright journeys** for nested, multi-step flows (approval → delivery → portal → handover; intake → visit → reservation → sold).

Coverage numbers are in §9. Ids such as `S-QUO-3` are used by the [API mapping](../architecture/05-api-inventory.md).

## 1. Route inventory

| Id | Route (hash under `/` unless absolute) | Screen | Parent | Availability |
| --- | --- | --- | --- | --- |
| S-HOME | `#dashboard` | Overview (Home) — real estate shows Real estate overview | top tab Home | all types |
| S-LEAD-1 | `#leads` | Leads (table/board/list) | Leads tab | all |
| S-LEAD-2 | `#leads/<leadId>` | Lead page (customer workspace) | Leads, search, any lead link | all |
| S-LEAD-3 | `#deals` | Deal pipeline (board) | Home → Pipeline/Board | all (hidden route) |
| S-CUST-1 | `#contacts`, `#contacts/<id>` | Customers → People (+ detail drawer) | Leads → Customers | module `contacts` |
| S-CUST-2 | `#companies` | Customers → Companies | People/Companies switch | module `contacts` |
| S-QUAL-1 | `#qualification`, `#qualification/qualified` | Lead qualification queue | Leads (hidden route), lead page | all |
| S-QUAL-2 | `#qualification/<leadId>` | Qualification form | queue → Review lead | all |
| S-CALL-1 | `#telecalling` | Calls: Overview, Call desk, Today, Call history, Campaigns | Calls tab | module `voice` |
| S-CALL-2 | `#telecalling/call-<leadId>` | Calls with "Simulate customer call" dialog open | lead page Call, Today, intake | module `voice` |
| S-CALL-3 | `#telecalling/<callId>` | Call page (summary, transcript replay, disposition) | history, overview, desk end | module `voice` |
| S-CAL-1 | `#calendar`, `#calendar/new`, `#calendar/new-<leadId>`, `#calendar/<taskId>` | Calendar (month grid) + appointment editor | Calendar tab | module `calendar` |
| S-TASK-1 | `#tasks`, `#tasks/new`, `#tasks/overdue`, `#tasks/<taskId>` | Tasks | Calendar → Tasks | module `tasks` |
| S-QUO-1 | `#quotes` and views `all, drafts, approvals, approved, sent, accepted, rejected, revisions, expired, viewed, reports, archived, history` | Quotation register | Deals tab | module `quotes` |
| S-QUO-2 | `#quotes/new`, `#quotes/new-<leadId>`, `#quotes/manual`, `#quotes/template-gallery`, `#quotes/opportunity` | Quotation composer start | Create quotation | module `quotes`, not Viewer |
| S-QUO-3 | `#quotes/edit-<quoteId>` | Quotation editor (workspace) | register row, viewer | editable states |
| S-QUO-4 | `#quotes/<quoteId>` | Quotation viewer | register, lead page, call page | module `quotes` |
| S-QUO-5 | `#quotes/cost-<leadId>:<unitId>` | Property cost sheet editor | matching, visit | real estate |
| S-QUO-6 | `#quotes/templates` | Quotation templates designer | More views → Templates | module `quotes` |
| S-QUO-7 | `#quotes/price-books` | Price books | More views → Price books | module `quotes` |
| S-PORT-1 | `/quote/<token>` | Customer quotation portal | delivered quotation | public |
| S-BOOK-1 | `#bookings` | Bookings (label per type: Admissions, Projects, Appointments…) | Deals → Bookings | module `bookings` |
| S-PAY-1 | `#payments` | Payments + simulated receipt | Deals → Payments | module `payments` |
| S-OPS-1 | `#projects`, `#projects/<projectId>` | Delivery / Operations (table, board, daily briefing) + project page | Deals → Delivery | module `tasks` |
| S-CAT-1 | `#catalog` | Catalogue (Properties, Courses, Departments, Loan products…) | Deals → Catalogue | module `catalog` |
| S-INBX-1 | `#inbox` | Inbox (conversations) | Leads → Inbox | module `inbox` |
| S-OWNR-1 | `#owner-assistant` | WhatsApp owner assistant (conversation, owner account, audit history) | More | module `inbox` |
| S-ANL-1 | `#analytics` | Analytics | Reports tab | module `analytics` |
| S-MKT-1 | `#marketing` | Marketing (Campaigns, Integrations) | Reports → Marketing | module `marketing` (not healthcare; hidden for Viewer/Agent) |
| S-INT-1 | `#intelligence` | Lead intelligence | Reports → Lead intelligence | module `intelligence` |
| S-RES-1 | `#research` | Research studio | More | module `research` |
| S-AGT-1 | `#agents` | Agent studio | More | module `agents` (hidden for Viewer/Agent) |
| S-VOICE-1 | `#voice` | Voice studio | More → Voice agent, Calls header | module `voice` |
| S-AUTO-1 | `#automation` | Automation studio (workflow editor, history) | More → Workflows | module `automation` (hidden for Viewer/Agent) |
| S-KNOW-1 | `#knowledge` | Knowledge base | More | module `knowledge` |
| S-MEM-1 | `#memory` | Business memory | More | module `knowledge` |
| S-SET-1 | `#settings` | Workspace settings: Appearance, Workspace, Industry, Data model, Pipelines, Navigation, Dashboards, Communications, Notifications | More → Business settings, profile | all |
| S-ADM-1 | `#admin` | Administration: Members, Teams, Permissions, Integrations, Subscription, Audit log | More → Administration | Owner, Admin, Manager, Super Admin |
| S-PLAT-1 | `#platform` | Platform administration: Organisations, Plans, Entitlements, Templates, Support, System activity, Preferences | direct route (no menu entry) | roles matching owner/super/platform |
| S-COM-1 | `#commercial` | Subscription and usage | More | admin roles |
| S-SEC-1 | `#security-controls` | Security and data (+ reset demo data) | More | admin roles |
| S-RE-1 | `#estate/intake`, `#estate/intake~<leadId>`, `#estate/intake~new` | Property lead inbox (+ capture panel, capture dialog) | Leads → Property enquiries | real estate |
| S-RE-2 | `#estate/match`, `#estate/match~<leadId>` | Find properties for a buyer | Leads → Find properties | real estate |
| S-RE-3 | `#estate/inventory`, `~<projectId>`, `~<projectId>:<unitId>` | Projects and inventory, project page, unit drawer | Deals → Inventory | real estate |
| S-RE-4 | `#estate/visits`, `~<visitId>`, `~new:<leadId>:<unitId>` | Site visits | Calendar → Site visits | real estate |
| S-RE-5 | `#estate/reservations`, `~<reservationId>` | Reservations and bookings | Deals → Bookings | real estate |
| S-RE-6 | `#estate/team` | Agents and channel partners | More | real estate |
| S-RE-7 | `#estate/automation` | Real estate follow-up rules | More → Property rules | real estate, not Viewer/Agent |
| S-RE-8 | `#estate/integrations` | Property integrations | More | real estate |
| S-PORT-2 | `/visit/<token>` | Customer site-visit booking | visit link | public |
| D-AUTH | (dialog) | Sign in / sign up / forgot / reset / onboarding (4 steps) / complete | profile → Sign-in and onboarding | all |

Unknown or disallowed routes fall back to the Overview (shell `visiblePage` rule).

## 2. Navigation map

```mermaid
flowchart LR
  H[Header] --> SW[Business type switcher · 6 units]
  H --> SR[Search ⌘K palette]
  H --> AI[Ask AI · Copilot drawer]
  H --> NEW[New ▾ · lead, call, appointment, quotation, task]
  H --> BELL[Notifications ▾]
  H --> PROF[Profile ▾ · theme, settings, favourites, walkthrough, shortcuts, demo role, sign-in]
  H --> T1[Home]
  H --> T2[Leads ▸ All leads · Inbox · Property enquiries* · Customers · Find properties*]
  H --> T3[Calls]
  H --> T4[Calendar ▸ Calendar · Site visits* · Tasks]
  H --> T5[Deals ▸ Quotations · Inventory* · Bookings* · Bookings · Payments · Delivery · Catalogue]
  H --> T6[Reports ▸ Analytics · Marketing · Lead intelligence]
  H --> T7[More ▾ · Workflows, Voice agent, AI agents, Property rules*, Integrations*, Agents & team*, WhatsApp assistant, Business memory, Knowledge base, Research · Admin: Business settings, Administration, Subscription and usage, Security and data]
```
`*` real estate only. Sub-navigation tabs appear under the header when the active group has more than one page.
Hidden routes reachable by links only: `#deals`, `#qualification`, `#companies`, `#platform`.

## 3. Screen hierarchy (nested interfaces)

Each line is a separate interface that needs data or performs an operation. `[M]` modal, `[D]` drawer,
`[P]` popover/menu, `[C]` command palette, `[N]` native confirm, `[T]` tab/view.

- **Shell**: switcher [P]; search [C] (groups: leads, customers, quotations, properties, units, tasks, quick actions, pages); New [P]; notifications [P] → mark all read; profile [P] → theme, settings, favourites, walkthrough [M] (15 or 8 stops, reset confirm), shortcuts [M], demo role select, sign-in [M]; Copilot [D]; toast.
- **Overview**: range [T] 7/30/90; team filter; KPI cards → leads/deals/telecalling; Start calling; New lead [M]; agenda → calendar; Call next list → lead/call; Pipeline → board; Recent activity → lead; Team → Ask AI [D].
- **Real estate overview**: date range; Start calling; New enquiry → capture [M]; KPI → intake/match/visits/reservations; funnel → pipeline; Needs attention → overdue tasks, expiring reservation, lead; projects → inventory; agents → team; sources → marketing.
- **Leads**: Export (CSV); Import [M] (file, preview, import N); New [M]; stage strip; view [T] Table/Board/List; search; Filters (stage, owner, source, verification, clear); Columns (7 toggles); Saved views select; Save view [M]; selection bar (assign owner, change stage → Stage move [M], delete [M]); board drag-and-drop → Stage move [M]; per-card stage select; pagination.
  - **Stage move [M]**: Manual (outcome required + suggestion chips; next action required + chips) | Auto (suggested outcome/next/stage select; confirm) → saves stage, next action, activity.
  - **Lead editor [M]**: name*, company, email, phone, stage, owner, source, value*, custom fields (text/number/date/select, required rules), tags; duplicate warning then confirm.
- **Lead page**: back; Call; favourite; More [P] (Ask Copilot, Customer inbox, Schedule appointment, Create quotation, Property matching*); Edit record [M]; Next action (Mark done | Call now | Open task | Create quotation | Schedule); stage track → Stage move [M]; tabs [T] Timeline (note composer, Log a call, follow-up date, upcoming list, filters All/Notes/Calls/Follow-ups/Quotes and visits/Documents) · Documents (file upload) · Related (quotations, appointments, shortlisted properties*); Customer requirements [accordion]; Requirements questions → Save requirements; Sales status; Property journey*; Lead signals + Score evidence → Ask Copilot.
- **Customers**: People/Companies switch; Export; New [M] (+ related CRM record, company, custom fields); search; status filter; sort; row Edit [M], Delete [M]; name → Detail [D] (fields, open lead, simulate call, related contacts/pipeline records, communication activity, Edit).
- **Qualification queue**: Verification and duplicates →; Configure questions [M] (sub-industry, questions textarea); queue tabs ×7; search; row Review lead → **Qualification form** (answers, notes, result, callback date, Save; Open lead; Simulate call).
- **Calls**: Voice agent settings →; Start simulated call [M] (lead, language, consent); tabs: **Overview** (KPIs, call next → desk, outcomes, languages, recent → call page) · **Call desk** (queue select, language, consent, Call → ringing → live transcript; Mute, Hold, Take over, End and save) · **Today** (ranked list, Call, Open lead) · **Call history** (table → call page) · **Campaigns** (New campaign [M]: name, voice agent, language, schedule, retry, handover, script, questions, lead checklist, consent, Review → Confirm; Run next queued call).
  - **Call page**: Open lead, Open related quotation, Create quotation; transcript replay play/pause; disposition + notes save; Move lead to stage → Stage move [M]; callback date; Review/Qualify lead; Open appointments; earlier calls.
- **Calendar**: Today/prev/next; day number → new appointment [M]; event → detail [D]; drag event to day (reschedule); New appointment [M].
- **Tasks**: Export; New task [M] (name, related record, type, due, owner, priority, status, reminder, recurrence, notes); search; scope (All/My/Team); status filter; sort; complete ✓ (creates next recurrence); Edit [M]; Delete [M]; row → detail [D]; pagination.
- **Quotations register**: Create quotation; status buttons with counts; More views [P] (Approved, Rejected, Expired, Revision requested, Viewed, Reports, Archived, Version history, Templates, Price books, Approval rules [D]); search; Filters and saved views [P] (created by, delivery, save view, load saved view, export CSV); select all/rows; row next-step link; row actions [P] (Preview, Edit draft, Duplicate, Archive/Restore, Delete draft → [M]).
  - **Composer start**: Back; Choose a customer [C]; Describe it (capture: text, attach files/images, record voice) + Generate; example prompts; Use a template; Blank document; Existing quotation [C].
  - **Editor**: Back; Undo; Redo; Templates [D] (preview grid, see all, preview, Branding and layout [D] (business name, contact, logo upload/remove, save as defaults, header, signatory, footer, accent), keep/use); Save draft; Review quotation [D] (issues, Edit line items, Request approval, Export PDF/Word/Print); side tabs Details (Customer → picker, Edit items [M] line editor: add item, price book, property charge, quantity, unit, rate, discount, tax, item details [M] specification/optional, remove; Payment schedule [M]; Edit terms [M]) · Ask AI (conversation, proposal apply/discard, what still needs confirmation); document canvas (zoom, fit, fullscreen, click a section to edit: customer, title, validity [date picker], lines, terms, payment, options [M]: requirements, follow-up date, package name, duplicate/remove package, compare packages, discount, advance, tax-inclusive, round, warranty, notes, change summary).
  - **Viewer**: Back; status chip; Export menu (PDF, Word, Print); More [P] (Edit draft / Create revised draft, Open customer portal, View customer lead, Activity and versions [D] → Compare versions); primary action (Request approval | Review approval [M] | Simulate delivery [M] | Reserve property unit [M] | Review operational handover [M] | Open project | Open customer portal | Edit); package select; version comparison selects.
    - **Owner approval [M]**: notes, voice modification (VoiceInput), Save for later, Request modification, Edit manually, Reject, Approve.
    - **Simulate delivery [M]**: confirm. **Reserve unit [M]**: expiry date. **Handover [M]**: project name, employee, deadline, milestones, documents.
  - **Templates designer**: Back, Duplicate, New template, Print sample; gallery; fields (name, accent, logo label/position, typography, page size, margin, tax column, logo upload/remove, header, footer, terms, signature); Save draft; Approve and activate; Learn from samples (5–10 files, preview select, simulate extraction).
  - **Price books**: Back, Export, Import CSV [M] (file, column mapping, preview, import pending), Add price item [M] (name, category, unit, cost, rate, tax, effective, valid until; Save for review; Approve); search; approval filter; row → edit [M].
- **Customer quote portal**: Print; package cards; package comparison; document; Request revision / Decline / Accept → confirm; Contact business (details).
- **Bookings / Payments / Catalogue / Marketing (generic operational pages)**: Export; New [M] with type-specific fields (booking instalments add/remove; payment booking + ≤ outstanding; marketing leads ≥ qualified ≥ conversions); search; status filter; sort; Edit/Delete [M]; detail [D] or receipt [M] with Print; Marketing tabs Campaigns/Integrations (Configure [M] source label + notes); report period; compare with prior period.
- **Analytics**: period; Export; dimension select (Attribution, Sales, Team, Communication); funnel; insight.
- **Delivery / Operations**: Team tasks, Calendar, Payments, Create task [M] (Manual/Text/Voice; employee, due, priority, recurrence, reminder, customer, project, attachment); views Table/Board/Daily briefing; project page (status select, accepted quotation link, task manager).
- **Inbox**: New conversation [M] (customer, channel); search; status; channel; thread select (marks read); Resolve/Reopen; Reply | Internal note; attach file; template select; Suggest reply; Simulate reply / Add note; customer panel (open CRM record, assign, tags, summarise, create follow-up); mobile back.
- **WhatsApp owner assistant**: Customer inbox →; tabs Conversation (5 quick prompts, message or voice note, preview, Review quotations, Approve action) · Owner account (phone, permissions, verification, Save) · Audit history.
- **Lead intelligence**: KPI tiles; 8 view tabs; search; select all/rows; Verify selected; Review [M] (Run contact checks, verification history, Preview merge → Confirm merge, override reason → Mark verified/unverified).
- **Research**: New research task [M] (name, URL, query, objective, source, schedule, fields → Run simulation); history list; Export CSV; Review import [M] (map field → Import to leads).
- **Automation studio**: New workflow [M] (5 templates); workflow select; Publish locally / Enable / Pause; tabs Editor (step type, Add step, canvas drag/connect/select, test condition, Validate, Test workflow; step form Save step; Next step + Branch → Connect step; remove connection; Remove step) · Execution history.
- **Agent studio**: New agent [M]; agent list; tabs Configuration (name, model, description, instructions, knowledge, tools, actions, permission, trigger, approval; Enable/Disable, Duplicate, Save) · Playground (Run test) · Execution history.
- **Voice studio**: Simulate call; tabs Call history (list, Play/Pause transcript, Request handover) · Agent configuration (name, campaign, language, voice, script, knowledge, inbound, outbound, consent, Save).
- **Knowledge base**: Add source [M] (title, type Text/FAQ/Website/Document, collection, file/URL/content, access); collection filter; search; source select; access select; Test a question.
- **Business memory**: Manage documents →; search; Open source.
- **Copilot [D]**: History, New, 9 suggested prompts, message + attach file, Send; per answer: sources table (expand), chart, evidence [accordion], action preview (Reject / Approve and create).
- **Settings**: 9 tabs (see §5 forms); Industry apply [N]; field remove [N]; object remove [N]; stage remove [N]; template delete [N].
- **Administration**: Members (role select per member, Revoke invitation [N], Invite form) · Teams (create) · Permissions (demo role, 5×4 matrix) · Integrations (Configure → draft form) · Subscription (plan select) · Audit log.
- **Platform**: Organisations (plan and status selects per org) · Plans · Entitlements (6 switches) · Templates registry · Support (status select, Log request) · System activity · Preferences (support email, maintenance flag).
- **Subscription and usage**: commercial form (plan, category, trial, monthly, onboarding, discount, referral) → Preview → Save; metered usage list.
- **Security and data**: policy form (cap, retention, session, link expiry, document access, consent, integrations) → Save; Open administration; Reset demo data → [M] confirm.
- **Real estate**: Intake (Verification & duplicates, CRM CSV import, Capture lead [M]: name, phone, email, campaign, ad set, ad, UTM, locality, custom fields, source, project, language, consent → duplicate check; lead panel: Open CRM lead, Find matching properties, Simulate call, WhatsApp acknowledgement, Log customer response, Record opt-out, Confirm consent, assignment history, conversation); Inventory (New/Edit project [M], Export, Import units [M] with template, Add unit [D], availability strip, search, type filter, availability filter, views Grid/Table/Floor matrix/Plot layout, unit context menu, unit drawer with history, brochure/layout/video/map links); Matching (buyer select, Scoring rules [M], Compare shortlist, requirements form + more details, matches: Shortlist, WhatsApp share, Plan site visit, Create cost sheet, Brochure, Map); Visits (Plan site visit [M] with slots + date picker; week calendar; status filter; visit panel: customer booking page, directions, reminder, cancel, feedback, complete, no-show, cost sheet); Reservations (accepted cost sheets list; panel: Open cost sheet, Confirm booking [M], Close deal [M], Record mock payment [M], Cancel [M]); Team (routing rule, manual reassignment, Add agent / Agent profile [M], directory, unassigned queue, assignment history); Rules (template list, Configure rule [M], Pause/Enable, test customer + Run simulated rule, execution history); Integrations (catalogue, sync direction, mapping, Save mapping, Test connection locally, history).
- **Visit portal**: Directions; slot select → Confirm site visit / Confirm reschedule; Cancel visit → Confirm cancellation / Keep visit.
- **Auth dialog**: Sign in, Create account, Forgot password, Reset, Back; onboarding: business name, type of business, company type, sub-industry, brand, invites → configuration (template vs AI-assisted description; modules) → review (stages, fields, agents, follow-up rule, template, modules, qualification questions, quotation samples, dashboard metrics) → Create my CRM → Open my CRM.

## 4. Popup, dialog and drawer inventory

| Overlay | Type | Opened from | Reads | Writes | Classification |
| --- | --- | --- | --- | --- | --- |
| Business type switcher | P | header | units of tenant | — (client selection) | data |
| Search | C | header, ⌘K | search across 6 entity groups | recent | data |
| Copilot | D | header, lead page, overview | threads, records | threads, messages, proposals, tasks, quotes | data |
| New / Edit lead | M | header, overview, leads, lead page | stages, owners, sources, fields | contact, lead, activity | data |
| Stage move | M | board, bulk, lead page, call page | latest call, notes, stages | lead, stage history, activity | data |
| Import CSV / Save view / Delete records | M | leads | — | import job, saved view, leads | data |
| Shortcuts / Walkthrough | M | profile | — | — | presentation (walkthrough reset writes demo data) |
| Auth + onboarding | native `<dialog>` | profile | templates, packs | tenant, unit, members, settings | data |
| Configure questions | M | qualification | question set | question set | data |
| Simulate call / Create campaign | M | calls | leads, consent | call, campaign | data |
| Customer/task/booking/payment/catalogue/campaign editors | M | operational pages | related records | the record | data |
| Record detail | D (receipt/quote: M) | operational pages | record + relations | — | data |
| New conversation | M | inbox | customers | conversation | data |
| Lead review (intelligence) | M | intelligence | lead, duplicates, history | checks, verification, merge | data |
| New research task / Import mapping | M | research | — | job, leads | data |
| New workflow | M | automation | templates | workflow | data |
| Create agent | M | agent studio | — | agent | data |
| Add knowledge source | M | knowledge | collections | source, file | data |
| Quotation: approval rules | D | register | rules | rules | data |
| Quotation: row actions, more views, filters | P | register | — | duplicate, archive, restore | data |
| Quotation: delete draft | M | register | — | quote | data |
| Quotation: customer / existing quotation / approved item pickers | C | composer | leads, quotes, prices | draft (client) | data |
| Quotation: edit sections, line editor, item details | M | editor | prices | draft (client) | data |
| Quotation: templates, branding, review | D | editor | templates, presets | defaults, version, transition | data |
| Quotation: activity and versions | D | viewer | versions, events | — | data |
| Quotation: owner approval, delivery, reserve unit, handover | M | viewer | rules | transitions, booking, project | data |
| Price item, Import price book | M | price books | — | price items | data |
| Capture property lead, project editor, import units, matching criteria, plan visit, confirm booking/close/cancel, record payment, agent profile, configure rule | M | real estate | | | data |
| Unit details | D | inventory | unit history | unit | data |
| Unit context menu | P | inventory grid | — | — | navigation |
| Reset demo data | M | security | — | demo data | demo-only |
| Settings confirms (apply template, remove field/object/stage, delete template, revoke invite) | N | settings, admin | — | config | data |

## 5. Form inventory (writes)

| Form | Fields (required *) | Client validation today | Backend operation |
| --- | --- | --- | --- |
| Lead | name*, company, email (format), phone, stage, owner, source, value* ≥ 0, custom fields (required per definition), tags | Zod `leadInput`; duplicate email/phone warning | `POST/PATCH leads` |
| Stage move | outcome*, next action* (manual) / suggested values | both required | `POST leads/stage-moves` |
| Qualification | answers (required questions*), notes, result, callback date ≥ today | required answers for Qualified | `PUT leads/{id}/qualification` |
| Question set | sub-industry, lines (`*` = required) | ≥ 1 question | `PUT qualification/question-set` |
| Follow-up | date* ≥ today | min date | `POST tasks` |
| Call start | lead*, language, consent* | consent checkbox | `POST calls` |
| Call disposition / callback | outcome, notes / date* | — | `PATCH calls/{id}/disposition`, `POST …/callback` |
| Call campaign | name*, agent*, language, schedule*, retry 0–5, handover, script*, questions, leads ≥ 1, consent | review step | `POST call-campaigns` |
| Task / appointment | name*, related, type, due*, owner, priority, status, reminder, recurrence, notes | — | `POST/PATCH tasks` |
| Customer (person/company) | name*, email, phone, company, owner, relation, notes, custom fields / sector, city, owner, status, website, notes | — | `POST/PATCH contacts|accounts` |
| Catalogue item | name*, category, price* ≥ 0, status, attributes | — | `POST catalog-items` |
| Booking | name*, related, status, balance due*, total*, notes, instalments (sum = total) | sum check | `POST bookings` |
| Payment | name*, booking*, date*, amount*, method, status, reference | ≤ outstanding | `POST payments` |
| Marketing campaign | name*, source, status, start*, spend*, leads*, qualified* ≤ leads, conversions* ≤ qualified | funnel check | `POST marketing-campaigns` |
| Quotation draft | title*, customer*, validity ≥ today, discount 0–100, advance ≥ 0 ≤ total, each line description/unit/quantity > 0/rate ≥ 0/tax 0–100/discount 0–100, ≥ 1 included line per package | `draftIssues()` | `POST quotes/{id}/versions` |
| Approval rules | threshold ≥ 0, below-cost reason toggle | — | `PUT settings/quotes.approval` |
| Template | name*, header*, colours, margin 8–42, logo PNG/JPG ≤ 150 KB | — | `POST/PATCH document-templates` |
| Price item / import | name*, unit*, cost/rate ≥ 0, tax 0–100, effective*, valid ≥ effective; CSV 1–500 rows, mapping, no duplicates | yes | `POST price-items`, `POST imports` |
| Handover | name*, employee, deadline* ≥ today, milestones, documents | yes | `POST quotes/{id}/handover` |
| Reservation | expiry* ≥ today | yes | `POST real-estate/reservations` |
| Mock payment (reservation) | amount* 1…outstanding | yes | `POST payments` |
| Capture property lead | name*, phone* (10 digits), email, campaign, ad set, ad, UTM, locality (required if field required), custom fields, source, project, language, consent | yes + duplicate | `POST real-estate/intake` |
| Project / unit / unit CSV | name*, location* / name*, area > 0, price ≥ 0, unique within tower+block / header + 1–500 rows | yes | `POST real-estate/projects|units`, `POST imports` |
| Buyer requirements | locations*, max budget* ≥ min, others optional | yes | `PUT leads/{id}/property-requirements` |
| Matching weights | 4 weights 0–100, ≥ 1 positive | yes | `PUT settings/real_estate.matching` |
| Site visit offer | customer*, property*, agent*, location*, first slot*, alternative | slot future + agent hours + no overlap | `POST real-estate/visits` |
| Agent profile | name*, hours HH:MM–HH:MM, capacity, commission 0–100, partner, project, availability | regex | `POST/PATCH agents` |
| Response rule | message*, language, hours*, attempts ≥ 1, delay (0–60 s for acknowledgement), handover, consent | yes | `PATCH automation-rules/{id}` |
| Connector mapping | direction, mapping lines `a → b` | test checks arrows | `PATCH integrations/{id}`, `POST …/test` |
| Inbox reply / note | text or attachment | non-empty | `POST conversations/{id}/messages` |
| Owner account | phone*, permissions, verification | — | `PUT owner-assistant/account` |
| Research task | name*, URL (http/https) or query*, objective, source, schedule, fields* | yes | `POST research-jobs` |
| Knowledge source | title*, type, collection*, content/URL/file per type, access | URL format | `POST knowledge-sources` |
| Agent config | name*, instructions*, model, knowledge, tools, actions, permission, trigger, approval | — | `PATCH ai-agents/{id}` |
| Voice config | name*, campaign, language, voice, script*, knowledge, inbound, outbound, consent | — | `PUT voice-agents/{id}` |
| Workflow step | name*, configuration* | graph validation (one trigger, connected, acyclic) | `PUT workflows/{id}/draft` |
| Settings forms | display name*, timezone, locale; field label*, type, options (select), required; object name*; stage name* unique; aliases; widgets; template name* + body*; notification switches | uniqueness checks | configuration endpoints |
| Admin forms | invite email* unique, role, team; team name*, department*; permission matrix; integration label*; plan | uniqueness | access/org endpoints |
| Platform forms | plan/status per org, entitlements, support request title*, support email*, maintenance | — | platform endpoints |
| Commercial | plan, category, trial, monthly, onboarding, discount 0–100, referral | preview step | billing endpoints |
| Security policy | cap ≥ 0, retention ≥ 1, session ≥ 5, link expiry ≥ 1, access, consent, integrations | min values | `PUT tenant/policy` |
| Auth / onboarding | email*, password* (≥ 8 for sign-up/reset), confirm match; business name*; samples 5–10 files ≤ 15 MB of pdf/docx/xlsx/csv/jpg/png | yes | identity + onboarding endpoints |
| Portal response | package, response, confirm | open + not expired | `POST public/quotes/{token}/responses` |
| Visit portal | slot* | available slot | `POST public/visits/{token}/confirm` |

## 6. Presentation-only controls (no backend requirement)

View switches (table/board/list, grid/table/matrix), column chooser, theme and appearance (stored per user, low
priority), print buttons, zoom/fit/fullscreen on the quotation canvas, transcript replay, timeline filter chips,
mobile Details/Preview toggle, accordions, "Show all templates", walkthrough navigation, sort headers (but sort is
sent to the API for server-side paging), map/brochure/video links (open external URLs).

## 7. Role-access matrix (as implemented in the UI)

| Capability | Owner | Admin | Manager | Executive | Viewer | Super Admin |
| --- | --- | --- | --- | --- | --- | --- |
| Read every module enabled for the unit | ✓ | ✓ | ✓ | ✓ | ✓ (no automation, agents, marketing) | ✓ |
| Create / edit records, run simulations | ✓ | ✓ | ✓ | ✓ | ✗ (buttons disabled) | ✓ |
| Approve quotations, prices, templates; approval rules; owner assistant actions | ✓ (and above threshold) | ✓ (below threshold) | ✗ | ✗ | ✗ | ✓ |
| Administration, Subscription and usage, Security and data | ✓ | ✓ | ✓ | ✗ | ✗ | ✓ |
| Platform administration | ✓ (role name matches "owner") | ✗ | ✗ | ✗ | ✗ | ✓ |
| Reset demo data | ✓ | ✓ | ✗ | ✗ | ✗ | ✓ |

The UI also checks `Agent`, `Member`, `Sales executive` in places, but those roles cannot be selected.
The server-side permission catalogue replaces this matrix ([API inventory](../architecture/05-api-inventory.md#permission-catalogue)).
Note that Platform administration being visible to tenant Owners is a prototype shortcut; in the backend it is
platform-staff only.

## 8. Business-type screen matrix

| Behaviour | Real estate | Interiors | Education | Healthcare | Sales & services | Loans |
| --- | --- | --- | --- | --- | --- | --- |
| Lead term / pipeline | Enquiry · 12 stages (New Lead … Deal Closed, Lost, On Hold) | Client enquiry · 5 | Student enquiry · 5 | Patient enquiry · 6 | Lead · 5 | Loan enquiry · 6 |
| Custom fields | Preferred locality, Site visit date, Unit preference | Property type, Measurement date, Design brief | Course preference, Intake date | Department, Preferred appointment date, Symptoms or reason | Business requirement, Decision date | Loan type, Document pickup date, Monthly income |
| Overview | Real estate overview (property command centre) | Overview | Overview | Overview | Overview | Overview |
| Extra navigation | Property enquiries, Find properties, Site visits, Inventory, Reservations, Property rules, Integrations, Agents & team | — | — | — (no Marketing) | — | — |
| Catalogue / bookings / calendar labels | Properties / Bookings / Site visits | Services / Projects / Consultations | Courses / Admissions / Counselling | Departments / Appointments / Appointments | Catalogue / Bookings / Calendar | Loan products / Disbursals / Document pickups |
| Qualification sub-industries | Open ventures, Plots, Agricultural lands, Farmhouses, Apartments, Villas, Commercial | Residential, Commercial, Farmhouse, Modular kitchens, Renovation | Schools, Colleges, Coaching, Consulting | Cardiology, Orthopaedics, General medicine, Paediatrics, Diagnostics | (general pack) | Home, Personal, Business, LAP |
| Quotation | Property cost sheet from inventory, reservation after acceptance | Packages, materials/labour, project handover | Fee proposal | Treatment estimate | Proposal | Fee quote |
| Handover label | Booking follow-up | Interior project | Admission follow-up | Appointment confirmation | Customer project | Lender submission |

The route × business-type rendering matrix (which heading each route shows for each unit) is in
`evidence/coverage.json → routeMatrix`.

## 9. Coverage tracker

See [coverage summary](02-coverage.md) (generated after the crawl) for counts per business type, outcome
categories, failures and the list of interactions that could not be exercised.
