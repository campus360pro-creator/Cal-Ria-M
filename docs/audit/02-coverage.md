# Phase 0 · Coverage tracker

Generated 2026-12-18 by `docs/audit/tools/report.mjs`. Numbers come from the crawl JSON in `evidence/`.

## Totals

| Measure | Value |
| --- | --- |
| Business types crawled | 6 (Admissions (education), Hospital (healthcare), Real estate, Sales & services (general), Loans, Interiors) |
| Route × business-type pages rendered | 267 of 267 attempted (0 failed to load) |
| Controls found on rendered pages (incl. repeats per row) | 10658 |
| Distinct controls clicked | 4590 |
| → redirect | 1851 |
| → no visible change | 1100 |
| → view change | 746 |
| → overlay | 644 |
| → not clickable | 108 |
| → download | 79 |
| → menu | 62 |
| Uncaught page errors | 6 |

## Per business type

| Unit | Pages rendered | Controls | Clicked | Overlays | Redirects | View changes | Not clickable | Page errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [Admissions (education)](interactions/academy.md) | 43/43 | 1696 | 723 | 124 | 289 | 105 | 17 | 1 |
| [Hospital (healthcare)](interactions/clinic.md) | 43/43 | 1703 | 729 | 106 | 318 | 107 | 16 | 1 |
| [Real estate](interactions/habitat.md) | 52/52 | 2140 | 939 | 134 | 409 | 139 | 24 | 1 |
| [Sales & services (general)](interactions/hq.md) | 43/43 | 1718 | 746 | 123 | 228 | 182 | 17 | 1 |
| [Loans](interactions/lending.md) | 43/43 | 1702 | 728 | 111 | 303 | 107 | 17 | 1 |
| [Interiors](interactions/studio.md) | 43/43 | 1699 | 725 | 108 | 304 | 106 | 17 | 1 |

## Route tracker

Status columns: **Insp** inspected (rendered and crawled for that unit) · **Doc** documented · **Dep** backend dependency identified · **API / Int / Test / Ver** not started (Phase 5+).

| Route | academy | clinic | habitat | hq | lending | studio | Doc | Dep | API | Int | Test | Ver |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `#dashboard` | ✓ Overview | ✓ Overview | ✓ Real estate overview | ✓ Overview | ✓ Overview | ✓ Overview | ✓ | ✓ | — | — | — | — |
| `#leads` | ✓ Student enquiries | ✓ Patient enquiries | ✓ Enquiries | ✓ Leads | ✓ Loan enquiries | ✓ Client enquiries | ✓ | ✓ | — | — | — | — |
| `#deals` | ✓ Admission pipeline | ✓ Treatment plan pipeline | ✓ Property deal pipeline | ✓ Deal pipeline | ✓ Loan application pipeline | ✓ Design project pipeline | ✓ | ✓ | — | — | — | — |
| `#contacts` | ✓ Customers | ✓ Customers | ✓ Customers | ✓ Customers | ✓ Customers | ✓ Customers | ✓ | ✓ | — | — | — | — |
| `#companies` | ✓ Customers | ✓ Customers | ✓ Customers | ✓ Customers | ✓ Customers | ✓ Customers | ✓ | ✓ | — | — | — | — |
| `#qualification` | ✓ Lead qualification | ✓ Lead qualification | ✓ Lead qualification | ✓ Lead qualification | ✓ Lead qualification | ✓ Lead qualification | ✓ | ✓ | — | — | — | — |
| `#qualification/qualified` | ✓ Lead qualification | ✓ Lead qualification | ✓ Lead qualification | ✓ Lead qualification | ✓ Lead qualification | ✓ Lead qualification | ✓ | ✓ | — | — | — | — |
| `#telecalling` | ✓ Calls | ✓ Calls | ✓ Calls | ✓ Calls | ✓ Calls | ✓ Calls | ✓ | ✓ | — | — | — | — |
| `#voice` | ✓ Voice studio | ✓ Voice studio | ✓ Voice studio | ✓ Voice studio | ✓ Voice studio | ✓ Voice studio | ✓ | ✓ | — | — | — | — |
| `#calendar` | ✓ Calendar | ✓ Calendar | ✓ Calendar | ✓ Calendar | ✓ Calendar | ✓ Calendar | ✓ | ✓ | — | — | — | — |
| `#tasks` | ✓ Tasks | ✓ Tasks | ✓ Tasks | ✓ Tasks | ✓ Tasks | ✓ Tasks | ✓ | ✓ | — | — | — | — |
| `#tasks/overdue` | ✓ Tasks | ✓ Tasks | ✓ Tasks | ✓ Tasks | ✓ Tasks | ✓ Tasks | ✓ | ✓ | — | — | — | — |
| `#quotes` | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ | ✓ | — | — | — | — |
| `#quotes/new` | ✓ Let’s create your quotation. | ✓ Let’s create your quotation. | ✓ Let’s create your quotation. | ✓ Let’s create your quotation. | ✓ Let’s create your quotation. | ✓ Let’s create your quotation. | ✓ | ✓ | — | — | — | — |
| `#quotes/templates` | ✓ Quotation templates | ✓ Quotation templates | ✓ Quotation templates | ✓ Quotation templates | ✓ Quotation templates | ✓ Quotation templates | ✓ | ✓ | — | — | — | — |
| `#quotes/price-books` | ✓ Price books | ✓ Price books | ✓ Price books | ✓ Price books | ✓ Price books | ✓ Price books | ✓ | ✓ | — | — | — | — |
| `#quotes/approvals` | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ | ✓ | — | — | — | — |
| `#quotes/accepted` | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ | ✓ | — | — | — | — |
| `#quotes/archived` | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ | ✓ | — | — | — | — |
| `#quotes/reports` | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ | ✓ | — | — | — | — |
| `#quotes/history` | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ Quotations | ✓ | ✓ | — | — | — | — |
| `#bookings` | ✓ Admissions | ✓ Appointments | ✓ Bookings | ✓ Bookings | ✓ Disbursals | ✓ Projects | ✓ | ✓ | — | — | — | — |
| `#payments` | ✓ Payments | ✓ Payments | ✓ Payments | ✓ Payments | ✓ Payments | ✓ Payments | ✓ | ✓ | — | — | — | — |
| `#projects` | ✓ Operations | ✓ Operations | ✓ Operations | ✓ Operations | ✓ Operations | ✓ Operations | ✓ | ✓ | — | — | — | — |
| `#catalog` | ✓ Courses | ✓ Departments | ✓ Properties | ✓ Catalogue | ✓ Loan products | ✓ Services | ✓ | ✓ | — | — | — | — |
| `#inbox` | ✓ Inbox | ✓ Inbox | ✓ Inbox | ✓ Inbox | ✓ Inbox | ✓ Inbox | ✓ | ✓ | — | — | — | — |
| `#owner-assistant` | ✓ WhatsApp owner assistant | ✓ WhatsApp owner assistant | ✓ WhatsApp owner assistant | ✓ WhatsApp owner assistant | ✓ WhatsApp owner assistant | ✓ WhatsApp owner assistant | ✓ | ✓ | — | — | — | — |
| `#analytics` | ✓ Analytics | ✓ Analytics | ✓ Analytics | ✓ Analytics | ✓ Analytics | ✓ Analytics | ✓ | ✓ | — | — | — | — |
| `#marketing` | ✓ Marketing | ↩ not offered (falls back to Overview) | ✓ Marketing | ✓ Marketing | ✓ Marketing | ✓ Marketing | ✓ | ✓ | — | — | — | — |
| `#intelligence` | ✓ Lead intelligence | ✓ Lead intelligence | ✓ Lead intelligence | ✓ Lead intelligence | ✓ Lead intelligence | ✓ Lead intelligence | ✓ | ✓ | — | — | — | — |
| `#research` | ✓ Research studio | ✓ Research studio | ✓ Research studio | ✓ Research studio | ✓ Research studio | ✓ Research studio | ✓ | ✓ | — | — | — | — |
| `#agents` | ✓ Agent studio | ✓ Agent studio | ✓ Agent studio | ✓ Agent studio | ✓ Agent studio | ✓ Agent studio | ✓ | ✓ | — | — | — | — |
| `#automation` | ✓ Automation studio | ✓ Automation studio | ✓ Automation studio | ✓ Automation studio | ✓ Automation studio | ✓ Automation studio | ✓ | ✓ | — | — | — | — |
| `#knowledge` | ✓ Knowledge base | ✓ Knowledge base | ✓ Knowledge base | ✓ Knowledge base | ✓ Knowledge base | ✓ Knowledge base | ✓ | ✓ | — | — | — | — |
| `#memory` | ✓ Business memory | ✓ Business memory | ✓ Business memory | ✓ Business memory | ✓ Business memory | ✓ Business memory | ✓ | ✓ | — | — | — | — |
| `#settings` | ✓ Workspace settings | ✓ Workspace settings | ✓ Workspace settings | ✓ Workspace settings | ✓ Workspace settings | ✓ Workspace settings | ✓ | ✓ | — | — | — | — |
| `#admin` | ✓ Administration | ✓ Administration | ✓ Administration | ✓ Administration | ✓ Administration | ✓ Administration | ✓ | ✓ | — | — | — | — |
| `#platform` | ↩ not offered (falls back to Overview) | ↩ not offered (falls back to Overview) | ↩ not offered (falls back to Overview) | ↩ not offered (falls back to Overview) | ↩ not offered (falls back to Overview) | ↩ not offered (falls back to Overview) | ✓ | ✓ | — | — | — | — |
| `#commercial` | ✓ Subscription and usage | ✓ Subscription and usage | ✓ Subscription and usage | ✓ Subscription and usage | ✓ Subscription and usage | ✓ Subscription and usage | ✓ | ✓ | — | — | — | — |
| `#security-controls` | ✓ Security and data | ✓ Security and data | ✓ Security and data | ✓ Security and data | ✓ Security and data | ✓ Security and data | ✓ | ✓ | — | — | — | — |
| `#leads/academy-0` | ✓ Ananya Rao | n/a | n/a | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#telecalling/call-academy-0` | ✓ Calls | n/a | n/a | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#quotes/new-academy-0` | ✓ Let’s create your quotation. | n/a | n/a | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#leads/clinic-0` | n/a | ✓ Ananya Rao | n/a | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#telecalling/call-clinic-0` | n/a | ✓ Calls | n/a | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#quotes/new-clinic-0` | n/a | ✓ Let’s create your quotation. | n/a | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#estate/intake` | n/a | n/a | ✓ Property lead inbox | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#estate/match` | n/a | n/a | ✓ Find properties for a buyer | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#estate/inventory` | n/a | n/a | ✓ Projects and property invent | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#estate/inventory~cedar` | n/a | n/a | ✓ Cedar Heights | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#estate/visits` | n/a | n/a | ✓ Site visits | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#estate/reservations` | n/a | n/a | ✓ Property reservations & book | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#estate/team` | n/a | n/a | ✓ Property agents & channel pa | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#estate/automation` | n/a | n/a | ✓ Real estate follow-up automa | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#estate/integrations` | n/a | n/a | ✓ Property integrations | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#leads/habitat-0` | n/a | n/a | ✓ Ananya Rao | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#telecalling/call-habitat-0` | n/a | n/a | ✓ Calls | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#quotes/new-habitat-0` | n/a | n/a | ✓ Let’s create your quotation. | n/a | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#leads/hq-0` | n/a | n/a | n/a | ✓ Ananya Rao | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#telecalling/call-hq-0` | n/a | n/a | n/a | ✓ Calls | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#quotes/new-hq-0` | n/a | n/a | n/a | ✓ Let’s create your quotation. | n/a | n/a | ✓ | ✓ | — | — | — | — |
| `#leads/lending-0` | n/a | n/a | n/a | n/a | ✓ Ananya Rao | n/a | ✓ | ✓ | — | — | — | — |
| `#telecalling/call-lending-0` | n/a | n/a | n/a | n/a | ✓ Calls | n/a | ✓ | ✓ | — | — | — | — |
| `#quotes/new-lending-0` | n/a | n/a | n/a | n/a | ✓ Let’s create your quotation. | n/a | ✓ | ✓ | — | — | — | — |
| `#leads/studio-0` | n/a | n/a | n/a | n/a | n/a | ✓ Ananya Rao | ✓ | ✓ | — | — | — | — |
| `#telecalling/call-studio-0` | n/a | n/a | n/a | n/a | n/a | ✓ Calls | ✓ | ✓ | — | — | — | — |
| `#quotes/new-studio-0` | n/a | n/a | n/a | n/a | n/a | ✓ Let’s create your quotation. | ✓ | ✓ | — | — | — | — |

## What the crawl cannot prove, and how it was covered

| Gap | Coverage |
| --- | --- |
| Multi-step flows (submit → approve → deliver → portal accept → handover; intake → visit → cost sheet → reservation → booking → payment → closure; campaigns; owner assistant approval) | Existing Playwright journeys, run against the production build on 18 Dec 2026: **54 passed, 1 failed** (axe colour-contrast on the Call desk `.text-text-primary`, a UI issue, not a flow failure) |
| Controls inside opened dialogs are listed, not clicked | Listed per overlay in the interaction logs; their writes are specified in the form inventory (01-ui-inventory.md §5) from source |
| "Not clickable" results | Classified: search **Clear** button is inert while the field is empty (expected); Calls → Recent call rows and Real-estate overview project cards time out in the crawler but were **clicked manually** in the browser and open the call page / project inventory; Inbox thread rows and one quotation-report row are the same locator limit (inbox threads are exercised by the Playwright "redesigned dialogs and inbox" journey) |
| Uncaught page errors | All 6 are one **real UI defect**: Automation studio → **Add step** triggers React error #185 (infinite update loop) and blanks the workspace; reproduced on the production build (register C-31) |
| Role variants (Viewer, Manager, Executive) | From source (role matrix §7) plus Playwright "Viewer can read established quotations and cannot start a draft"; the crawl runs as Owner |
| Public pages `/quote/<token>`, `/visit/<token>` | Need a delivered quotation / offered visit in the same browser; exercised by the business and real-estate Playwright journeys |
| Native `window.confirm` prompts in settings | Crawler dismisses them; recorded as "native dialog" results |
| External integrations, real calls, real messages, payments, AI | Do not exist in the prototype (simulated); nothing to inspect beyond the simulation UI |
| Responsive layouts | Playwright redesign suite renders all main routes at 1440, 1100, 820 and 390 px without horizontal overflow (passed) |
