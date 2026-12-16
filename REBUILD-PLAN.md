# Real‑estate CRM dashboard: teardown and rebuild plan

Source studied: the Lintel demo at demo.codeandchill.store (a **paid template** sold on Code and Chill).
Goal: build our own app with the same features and interaction quality, filled with **your** details.

> Licensing note: Lintel is a commercial template. If you want its exact look, the clean route is to buy it
> (the "Buy this template" link) and customise it. Otherwise we build our own: same features and UX patterns,
> our own name, logo, colours, photos and copy. This plan assumes we build our own.

---

## 1. What the original is built with
| Area | Finding |
|---|---|
| Framework | Vite build, **plain JS** (no React): one 190 KB bundle plus per‑page CSS (overview, listing‑kit, deals, leads, contacts) |
| Routing | Hash router: `#/overview`, `#/rentals`, `#/sales`, `#/deals`, `#/leads`, `#/leads/:id` (drawer), `#/property/:slug` (detail page) |
| Data | Seed data stored in **localStorage** with a version key; "Reset demo data" puts the seed back. Theme is saved in `lintel:theme` |
| Font | Plus Jakarta Sans, weights 400–800 |
| Downloads | Client‑side `Blob` → `<a download>`, e.g. `hollis-modern-house-brochure.txt` (address, price, specs, description, features, agent). Print uses `window.print()` |
| Keyframes | `flash`, `fade`, `ping` (unread dot), `blink`, `ov-pulse`, `ld-glow` (hot lead) |
| Easing | `--ease: cubic-bezier(.2,.8,.2,1)` used everywhere |

### Design tokens (light; dark mode overrides each one)
- Background `#eef0f4` with a three‑colour soft **mesh gradient** (blue `#d3dcfa`, peach `#fbdcc6`, mint `#d2ebe2`)
- **Glass** cards: `#ffffff80` / `b3` / `db` with a white rim, inset highlight and a long soft shadow
- Accents: cobalt `#2f5bea`, apricot `#ff8a3d`, mint `#138a63`, rose `#d93f45`, ink `#121722`, each with a `-soft` tint
- Radii: card 24, tile 18, controls fully round (999). Gap 14px; gutter `clamp(14px,1.4vw,24px)`
- Dark theme: `#0e1117` background, translucent white glass, brighter accents

## 2. App shell (on every page)
- **Top bar**: logo · round icon buttons: Search (⌘K), Live chat (unread badge), Notifications (dot), Theme toggle (moon/sun), Avatar
- **Tab nav**: wide segmented bar with 6 tabs. The black active pill **slides** to the new tab; Leads shows a count badge
- **Search palette** (⌘K or `/`): blurred backdrop, grouped results (Pages, Properties with thumbnail + price, People), arrow keys + Enter
- **Notifications popover**: list with time and unread dot, "Mark all read"
- **Account menu**: Create… · Keyboard shortcuts · Light / Dark / Match system (radio) · Reset demo data (red)
- **Shortcuts sheet** (`?`): slides in from the right. Shortcuts: ⌘K or / search, N create, G then O/R/S/D/L/C go to a page, M chat, Esc close
- **Chat panel**: right‑side panel (`--chat-w` 320–380px) with a scrim
- Page change: the old view fades out and the new one fades in; header numbers **count up** from 0

## 3. Pages
### Overview
- Greeting ("Good morning, {name}") + 4 stat chips (active listings, under offer, commission this month, avg. days on market)
- "New listing" button + ⋯ menu: Rental listing, Book a viewing, New lead, Open the deal board, Open the lead inbox
- **Commission chart**: 6M/12M toggle, options menu, expand; smooth area line with a dashed team‑target line, monthly x‑axis
- **Featured listing carousel**: photo, 01/10 counter, previous/next, auto‑advance, "Book a viewing"
- Pipeline by stage (link to the board), Today's agenda, Portfolio map, Rentals summary, Top agents, Activity feed

### Rentals
- Stats: occupancy %, monthly rent roll, vacant units, leases ending in 90 days, plus "New rental"
- **Rent roll** bar chart (+8% in 12 months), **Lease calendar** list with date tiles and action buttons (mark signed, book a viewing, message)
- Search · filter chips with counts (All / Vacant / Let / Application) · sort menu (Newest…)
- Property cards: status badge, favourite heart, quick actions (record an application, message the landlord)

### Sales
- Stats + "New listing" · Grid / List / **Map** view switcher
- **Market pulse**: asking price vs. independent estimate, ± bars, Above/Below legend
- Chips: All / Draft / For sale / Under offer / Sold · Property type and Bedrooms dropdowns · sort · Clear filters
- Card actions: favourite, record an offer, copy the listing link

### Deals (kanban)
- Stats + "Record offer" · agent avatar filters · All / Sale / Rent toggle
- Columns: Viewing → Offer → Negotiation → Under contract (count, total value, coloured progress bar)
- Card: photo, SALE stamp, name, buyer avatar, price, change vs. asking (±%), date, days left, ⋯ menu
- Moving a card to another stage animates (the `dl-fly` clone flies across)

### Leads (inbox)
- Stats (new in 24h, avg. score, conversion, hot 80+), **Export**, "New lead", Newest sort
- Search · Buy/Rent/Sell toggle · stage chips (New, Contacted, Qualified, Viewing booked, Converted, Lost)
- Row: avatar, intent tag, budget, area, beds, source, time, thumbnail, **score ring**
- **Lead drawer** (`#/leads/:id`): stage stepper, suggested matching properties, score breakdown (budget fit, intent, source, recency, reachable), contact details, assigned agent
- Side cards: Response time (avg. wait, target bar, reply queue) and Lead sources donut

### Contacts
- Stats (total and starred, buyers, tenants, owners) · "New contact"
- Chips: Buyers / Sellers / Tenants / Landlords / Investors · sort by last contact
- Card: photo or initials, star, role tag, city, budget or listings, last contact, owner agent, email and chat buttons

### Property detail (`#/property/:slug`)
- Back button, title, address, status; icon toolbar (calendar, gallery, favourite, tag, map, edit, share); **Download** (brochure .txt) and **Print**
- Stage tracker: Listing → Marketing → Viewings → Closing, with avatars
- Tabs: Overview, Planning, Activities, History, Tasks, Documents, Media Files, In Map, The Owner
- **Price gauge** (target vs. lowest acceptable, risk label: High risk / Ambitious / Fair price), Preview gallery 1/6 with floor plans

## 4. Create forms (modals, all save to localStorage)
| Form | Fields |
|---|---|
| Listing for sale / Rental | Property name, Street address, Neighbourhood, Type, Bedrooms, Bathrooms, Area (ft²), Listing agent |
| Offer | Property, From, Amount ($), Stage, Target close, Note |
| Lead | Name, Email, Phone, Source, Looking to, Budget ($), Area, Interested in, Message |
| Contact | Full name, Email, Phone, City, Type |
| Viewing / event | Title, Kind, Assigned to, Date, Time, Property, With |

Modal style: centred card, blurred backdrop, rounded fields, Cancel and black Save. Esc and backdrop click close it.

## 5. How we'll build it
**Stack:** Vite + React + TypeScript, CSS variables for tokens (light and dark), Framer Motion for the sliding pill, drawers and card moves,
dnd‑kit for the kanban, Recharts for charts, Zustand with localStorage persistence (later a Supabase or Neon backend if you want real data).

**Phases**
1. Tokens, mesh background, glass card, buttons, chips, badges, menus, modal, drawer, toast; light and dark
2. Shell: top bar, sliding tab nav, router, search palette, notifications, account menu, shortcuts, chat panel
3. Data layer: typed models (Property, Deal, Lead, Contact, Event, Agent), seed with **your** details, persist and reset
4. Pages in order: Overview → Sales → Rentals → Deals → Leads → Contacts → Property detail
5. Create, edit and delete flows for every form; drag‑to‑move deals; favourites; filters, sort and search
6. Exports: brochure (.txt or PDF), leads CSV, contacts vCard, calendar .ics; print stylesheet
7. Polish: count‑up numbers, page fades, carousel auto‑play, `prefers-reduced-motion`, keyboard access, responsive check, side‑by‑side visual review

## 6. What I need from you
- App name and logo (or I propose some), brand colours, or keep the cobalt/apricot feel
- Your name, agency, agents, phone and email, and city or area
- Real listings and photos, or generated placeholders
- Demo only (localStorage) or a real backend with login
