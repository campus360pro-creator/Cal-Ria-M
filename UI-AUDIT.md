# UI audit: Calibrant vs Cal-Ria-M vs Lucent
For an **AI telecalling + CRM** product sold to **real estate**, **interiors**, then **hospitals / clinics (reception & bookings)**.

Audited 15 Dec 2026. Lucent and Calibrant were checked live in the browser at 1440 px wide; Cal-Ria-M from its saved screenshots in `~/cal-ria-m/docs/screenshots`.

---

## 1. What each one is

| | **Calibrant** (our Lintel-style build) | **Cal-Ria-M** (your Next.js app) | **Lucent** (Code and Chill template) |
|---|---|---|---|
| Kind | Visual demo, browser-only data | Real app, real workflows, tests | Visual demo, browser-only data |
| Built for | Property agency (resale/rent) | Developer project sales (Hyderabad) | Generic B2B sales team |
| Top navigation | 6 tabs | 9 top tabs **+ 11 sidebar icons** + Copilot | 7 tabs + 8-icon quick rail |
| Look | Glass, photos, heavy motion | Plain white cards, one blue | Soft glass, coloured cards, calm |
| Telephony | None | "Call · Telugu", voice notes | "Log a call" form only (manual) |
| AI | None | Copilot, automation journeys | None |
| Theming | Light/dark only | Light/dark | **Full Appearance studio** (see §3) |
| Licence | Look copied from paid template | **Yours** | Paid template |

## 2. Lucent, screen by screen

**Top bar** — logo · 7 pill tabs (Overview, Pipeline, Customers, Schedule, Finance, Growth, Projects) · Search ⌘K · Notifications (3) · Theme toggle · Settings · Profile menu.
**Left quick rail (8)** — Search, Create new, Favourite customers, Today's agenda, **Log a call**, Compose email, Copy link, Export CSV, More.

| Module | Header stats | Controls | Main content |
|---|---|---|---|
| Overview | Won this month, Open pipeline, Win rate | 6M/12M, card ⋯ and ↗ expand | Revenue line, Hot deals cards, Team quota ring, Stage mix bar, Leaderboard, **Today checklist (0 of 4 done)**, Coming up, Recent activity |
| Pipeline | Open, Weighted forecast, Closing this month | Search, owner avatar filter, Board/List, Export, New deal, "+" per column, Include won & lost | Colour-filled kanban (4 stages) + Won/Lost drop zones on the right |
| Customers | — | Search, All/Enterprise/Mid-market/SMB, sort, Grid/Table, Export, New customer, ★, Email, Call per card | Card grid |
| Customer detail | Won, Open, Upcoming tasks | ★, share, edit, email, **call**, new deal, schedule | Interaction history cards, profile card, **task calendar**, stage funnel, editable detail list |
| Schedule | Tasks today, This week, Overdue | Person filter, **Calls / Meetings / Tasks / Emails** filters, New task, Month/Week | Team calendar with done-checkboxes |
| Finance | Collected, Outstanding, Overdue | 6M/12M, New invoice, All/Draft/Due/Overdue/Paid, search | Cash-flow chart, aging buckets, invoice table |
| Growth | New customers, Avg deal, Sales cycle | 3M/6M/12M, Export, $/% | Revenue by segment, **Lead sources (WhatsApp, Website…)**, win-rate trend, top customers |
| Projects | Active, % complete, Due soon | Planning/In progress/In review/Done, search, New project | Onboarding progress cards ("Next: Workflow setup") |
| Settings | Team, Alerts, Storage | Profile · Team · Notifications · Appearance · Data | see §3 |

## 3. Lucent Settings → Appearance (the part you liked)
Live preview panel on the right; everything applies instantly and saves on the device.
- Theme: Light / Dark / System
- Glass style: Frost / Milk / Prism / Clear·Ocean
- Palette presets: Lagoon / Reef / Harbor / Ember / Fern, **plus Primary & Secondary hex pickers**
- Background scene: Clear / Mist / Sage / Sand / Blush / Stone, or own tint
- Text size S/M/L/XL · Blur amount · Glow · Heading font · Glass vs Solid · Roundness · Comfortable/Compact density · Focus ring · Motion Full/Calm · Ambient motion · Week starts Mon/Sun · Reset

**Why it matters for selling:** each client can put in **their brand colours** (white-label) in seconds, older reception staff can pick **L/XL text + Solid + Calm**, and power users pick **Compact**.

---

## 4. Verdict per audience

**Clients (business owners who buy):** Lucent > Calibrant > Cal-Ria-M. Lucent looks most premium and "calm"; Appearance = instant white-label demo.
**Agents / telecallers (use it 8 hrs a day):** Cal-Ria-M > Lucent > Calibrant. Cal-Ria-M has the real workflow; Lucent's Schedule + Today list are the right daily shape; Calibrant is too animated.
**Hospital reception:** none fits as-is. Needs a booking calendar, big text, few buttons — Lucent's Schedule + Appearance (XL, Solid, Calm) is the best starting point.

**Overall:** Build on **Cal-Ria-M's code and data model**, re-skin it with **Lucent's design language** (not its code), and add the missing telecalling screens. Do not ship Calibrant or Lucent code — both are someone else's paid template.

---

## 5. Take this from there

| Area | Take from | Why |
|---|---|---|
| App shell: centred pill tabs + left quick rail | **Lucent** | Clean, ≤7 tabs; rail = one-click actions (Call, Log call, Agenda) |
| Settings → Appearance studio + live preview | **Lucent** | White-label for every client; accessibility (text size, calm, solid) |
| Today / agenda checklist on home | **Lucent** Overview | What a telecaller needs first thing |
| Team schedule with Calls/Meetings/Tasks filters | **Lucent** Schedule | Becomes the call queue + bookings calendar |
| Customer detail (history cards, task calendar, profile, editable fields) | **Lucent** + Calibrant contact page | Best "one person" screen; add call recordings & AI summary here |
| Lead source chart (WhatsApp, Website…) | **Lucent** Growth | Campaign ROI for clients |
| Drag-and-drop deal board with Won/Lost zones | **Lucent** look + **Calibrant** drag feel | Satisfying and clear |
| Lead inbox, routing, site visits, reservations, cost sheet, integrations, automation journeys | **Cal-Ria-M** | Real business logic already built and tested |
| Projects/units inventory, floor matrix | **Cal-Ria-M** | Real-estate specific |
| Property map with price pins, photo cards | **Calibrant** | Agents and buyers grasp it instantly |
| Price gauge / offers comparison | **Calibrant** property page | Good for negotiation calls |
| Finance (invoices, aging) | **Lucent** | Useful for interiors (milestone billing) and clinics |
| Projects with "Next step" progress | **Lucent** Projects | Fits interiors execution tracking |

## 6. Missing in all three (must build for AI telecalling)
1. **Dialer / call console** — click-to-call, live call panel, mute/hold/transfer, disposition buttons (Interested, Call back, Not reachable, Booked).
2. **Call queue / campaigns** — today's list to dial, auto-next, retry rules, DND hours.
3. **AI agent monitor** — live calls by the AI, transcript streaming, "take over" button.
4. **Recordings + AI summary + sentiment** on every lead/patient timeline.
5. **AI agent builder** — script, voice, language (Telugu / Hindi / English), knowledge base, handoff rules.
6. **Analytics** — connect rate, talk time, bookings per 100 calls, cost per booking.
7. **Industry presets** — Real estate (site visits), Interiors (consultation → design → execution), Hospital (doctor, slot, token, reminder).

## 7. Suggested navigation (one product, three industries)
`Home · Leads · Calls · Calendar · Deals · Reports` + quick rail (Call, Log, Agenda, Search, Create) + Settings (Profile, Team, AI agents, Integrations, Appearance, Billing).
Industry words change per workspace: Deals → *Bookings* (hospital) / *Projects* (interiors); Site visit → *Appointment* / *Consultation*.
