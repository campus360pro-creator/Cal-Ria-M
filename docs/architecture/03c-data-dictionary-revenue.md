# Data dictionary · part 3 — catalogue, quotations, commerce, operations, real estate

> **Revalidated 18 Dec 2026.** This document is part of the baseline. Items changed by the revalidation are marked inline with their register id; see the [corrections register](12-corrections-register.md) and [database audit](09-database-audit.md). Where this page and the audit disagree, the audit wins.

Schema `app`, **T** and forced RLS on every table. Conventions: [part 1](03-data-dictionary.md).

## Catalogue and price books

### 73. catalog_items — Products & services
**T B K A V S**. `name` (unique per unit, lower), `category text check in (product, service, package, material,
labour)`, `default_unit text`, `description text`, `attributes jsonb` ("Custom attributes"), `status check in
(available, limited, unavailable)`, `sku text`, `list_price_paise bigint ≥ 0`.

### 74. price_items — reviewed prices used by quotations
**T B K A V S**
| Column | Type | Null | Default | Constraints | Meaning / UI |
| --- | --- | --- | --- | --- | --- |
| catalog_item_id | uuid | yes | | → catalog_items | Link to what is sold |
| name | text | no | | unique (org_id, business_unit_id, lower(name), unit) where deleted_at is null | "Item" |
| category | text | no | | | |
| unit | text | no | | | |
| cost_paise | bigint | no | 0 | ≥ 0 | Cost price (margin, below-cost warning) |
| rate_paise | bigint | no | | ≥ 0 | Selling price |
| tax_rate_pct | numeric(5,2) | no | 0 | 0–100 | GST rate |
| hsn_sac | text | yes | | | Tax classification code |
| effective_from | date | no | | | |
| valid_until | date | yes | | ≥ effective_from | |
| approval_status | text | no | 'pending' | check in (pending, approved) | Only approved + in validity are "usable" |
| approved_by / approved_at | | yes | | | Owner review |
| source | text | no | | | Provenance (Price book, Historical CSV, Catalogue fixture) |
| current_version | int | no | 1 | | |

Any edit resets `approval_status` to pending (current UI rule) and writes a version row.

### 75. price_item_versions
**T K**. `price_item_id →`, `version int` unique per item, full snapshot of the priced columns, `changed_by`, `changed_at`.
Immutable (update/delete revoked). Quote lines reference `(price_item_id, version)`.

## Document templates

### 76. document_templates — Quotation templates
**T B K A V S**. `name`, `kind text default 'quotation'`, `status check in (draft, active)`, `current_version int`,
`preset_key → document_template_presets null`, `layout jsonb` (header, footer, terms, color, typeface, logo position,
logo_file_id, signature, paper A4/Letter, margin 8–42, show_tax, business name/contact). Activation requires
`templates.approve` (owner/admin).

### 77. document_template_versions
**T K**. `template_id →`, `version int`, `layout jsonb`, `created_by`, `created_at`, `extracted_from_file_ids uuid[]`
("Learn from sample documents"). Immutable.

## Quotations

### 78. quotes
**T B K A V S**
| Column | Type | Null | Default | Constraints / index | Meaning / UI |
| --- | --- | --- | --- | --- | --- |
| number | text | no | | unique (org_id, business_unit_id, number) | Q-1001 from `number_sequences` |
| lead_id / contact_id | uuid | yes | | → (same unit) | "Who is it for?" (optional at first) |
| customer_name | text | no | | | Free-text customer when no lead |
| title | text | no | | | Current version title (denormalised for lists) |
| state | text | no | 'draft' | check in (draft, pending_approval, approved, sent, accepted, rejected, revision_requested) | Status chip |
| current_version | int | no | 1 | | |
| delivered_version | int | yes | | ≤ current_version | Version shown on the portal |
| accepted_package_key | text | yes | | | Customer's chosen package |
| valid_until | date | no | | | Expired = sent/approved and past this date (computed, not stored) |
| follow_up_date | date | yes | | | "Open for follow-up" |
| total_paise | bigint | no | 0 | | Primary package total of current version (list, reports) |
| owner_user_id | uuid | no | | → memberships | Creator / owner filter |
| property_unit_id | uuid | yes | | → property_units | Real-estate cost sheet |
| project_id | uuid | yes | | → projects | After handover |
| archived_at | timestamptz | yes | | | Archive / restore |

Indexes: `(org_id, business_unit_id, state, updated_at desc)`, `(org_id, lead_id)`, trigram on title/number.

### 79. quote_versions — immutable snapshots
**T K**. `quote_id →`, `version int` unique per quote, `reason text not null` ("Change summary"), `draft jsonb not null`
(complete document: customer, title, requirements, validity, follow-up, terms, notes, discount, tax-inclusive, rounding,
advance, milestones, template snapshot, packages, property snapshot), `totals jsonb not null` (per package: subtotal,
discount, tax, tax breakdown by rate, rounding, total, advance, due — computed server-side with integer paise),
`created_by`, `created_at`. Update and delete revoked; a trigger rejects changes.

### 80. quote_lines — normalised lines per version (reporting)
> **Dropped (C-12)** — lines live in the version snapshot.
**T K**. `quote_version_id →`, `package_key text`, `package_name text`, `position int`, `description`, `specification`,
`quantity numeric(14,3) > 0`, `unit`, `rate_paise bigint`, `cost_paise bigint null`, `discount_pct numeric(5,2)`,
`tax_rate_pct numeric(5,2)`, `optional bool`, `price_item_id → null`, `price_item_version int null`,
`price_source text`, `line_total_paise bigint`. Written once with the version.

### 81. quote_events — activity and versions drawer
**T K**. `quote_id →`, `version int`, `actor_type check in (member, customer, system)`, `actor_user_id → null`,
`actor_name text`, `action text check in (created, saved, submitted, approved, revision_requested, rejected,
delivered, viewed, accepted, declined, customer_revision_requested, duplicated, archived, restored,
handover_created, reserved)`, `note text`, `occurred_at`. Index (org_id, quote_id, occurred_at).

### 82. quote_approvals — Pending approvals queue
> **Dropped (C-12)** — queue = `quotes.state = pending_approval`; decisions in `quote_events`.
**T K A**. `quote_id →`, `version int`, `requested_by`, `requested_at`, `required_role text` (admin | owner when
≥ threshold), `threshold_paise bigint`, `below_cost bool`, `decision check in (pending, approved, revision_requested,
rejected)`, `decided_by`, `decided_at`, `note text`. Partial unique (quote_id) where decision = 'pending'.

### 83. quote_responses — customer portal decisions
**T K**. `quote_id →`, `version int`, `share_link_id →`, `package_key text`, `response check in (accepted, rejected,
revision_requested)`, `responder_name text`, `ip inet`, `user_agent text`, `responded_at`, `idempotency_key text unique`.

### 84. share_links — customer-facing tokens (quote portal, site-visit booking)
**T B K A**
| Column | Type | Null | Constraints | Meaning |
| --- | --- | --- | --- | --- |
| purpose | text | no | check in (quote_portal, visit_booking) | |
| token_hash | text | no | unique | SHA-256 of a 32-byte random token (token never stored) |
| resource_type / resource_id | text / uuid | no | | quote / site_visit |
| resource_version | int | yes | | Quote version delivered |
| recipient_contact_id | uuid | yes | → contacts | |
| expires_at | timestamptz | no | | From validity / `org_policies.link_expiry_days` |
| revoked_at | timestamptz | yes | | A new delivery revokes older links |
| first_viewed_at / last_viewed_at | timestamptz | yes | | "Customer opened portal" |
| view_count | int | no | default 0 | |

Public endpoints resolve the token **without** a tenant context through a `SECURITY DEFINER` function that returns
only `(org_id, resource)`; the request then continues inside that tenant's context.

## Commerce

### 85. bookings — bookings, reservations, admissions, orders
**T B K A V S**
| Column | Type | Null | Default | Constraints | Meaning / UI |
| --- | --- | --- | --- | --- | --- |
| number | text | no | | unique per unit | |
| kind | text | no | 'general' | check in (general, property_reservation, admission, order, appointment_package) | Terminology per business type |
| title | text | no | | | |
| lead_id / contact_id | uuid | yes | | → | Customer |
| quote_id / quote_version | uuid / int | yes | | → quotes | Accepted cost sheet |
| property_unit_id | uuid | yes | | → property_units; required when kind = property_reservation | |
| status | text | no | 'pending' | check in (pending, reserved, confirmed, closed, cancelled, expired) | Pending/Confirmed/Cancelled (generic), Reserved/Booked/Closed (property) |
| total_paise | bigint | no | | ≥ 0 | |
| paid_paise | bigint | no | 0 | 0 ≤ paid ≤ total (maintained by payment service) | Paid / Outstanding |
| hold_expires_at | date | yes | | | Reservation expiry |
| balance_due_date | date | yes | | | |
| confirmed_at / closed_at / cancelled_at | timestamptz | yes | | | |
| cancel_reason | text | yes | | | |
| notes | text | yes | | | |

Partial unique: one active (reserved/confirmed) property booking per unit.

### 86. payment_schedule_items — instalments
**T K A V**. `booking_id →`, `title`, `due_date`, `amount_paise > 0`, `position`, `status check in (due, partially_paid,
paid, waived)`. Service check: sum of items = booking total (current UI validation).

### 87. payments
**T B K A V**
| Column | Type | Null | Constraints | Meaning / UI |
| --- | --- | --- | --- | --- |
| booking_id | uuid | yes | → bookings | Booking |
| schedule_item_id | uuid | yes | → payment_schedule_items | |
| amount_paise | bigint | no | > 0 | Amount |
| method | text | no | check in (bank_transfer, upi, card, cash, cheque, online_gateway) | Method |
| status | text | no | check in (pending, paid, failed, refunded) | |
| paid_on | date | yes | | Payment date |
| reference | text | yes | | UTR / cheque no. |
| receipt_number | text | yes | unique per unit | Simulated receipt → real receipt |
| receipt_file_id | uuid | yes | → files | Generated PDF |
| provider / provider_payment_id | text | yes | unique | Future gateway |
| recorded_by | uuid | no | → memberships | |

Recording a payment runs in a `SERIALIZABLE` transaction with the booking row locked, so concurrent payments cannot
exceed the outstanding balance. A paid reservation cannot be cancelled without a reviewed refund (current rule).

## Operations

### 88. projects — operational handover
**T B K A V S**. `number` unique per unit, `title`, `quote_id → unique`, `lead_id →`, `owner_user_id →`,
`deadline date ≥ created date`, `amount_paise`, `advance_paise`, `status check in (planned, in_progress, complete,
on_hold)`, `milestones text`, `required_documents text`. Tasks link via `tasks.project_id`.

## Real estate (enabled for business units whose type is `real`)

### 89. property_projects
**T B K A V S**. `name` (unique per unit), `property_type check in (apartment, villa, residential_plot, commercial,
agricultural_land, farmhouse, open_venture)`, `location text`, `city`, `builder`, `rera_number`, `amenities text[]`,
`possession_date date`, `latitude numeric(9,6)`, `longitude numeric(9,6)`, `image_file_id`, `brochure_file_id`,
`layout_file_id`, `video_url`, `document_refs text`, `status check in (active, sold_out, archived)`.
URLs from the UI become uploaded files; external links stay as `https` URLs validated server-side.

### 90. property_units — units and plots
**T B K A V S**
| Column | Type | Null | Constraints | Meaning |
| --- | --- | --- | --- | --- |
| project_id | uuid | no | → property_projects (same unit) | |
| name | text | no | unique (project_id, lower(tower), lower(block), lower(name)) where deleted_at is null | "101", "Plot 21" |
| tower / block | text | no | default '' | |
| floor | smallint | no | ≥ 0 | |
| bhk | text | yes | | |
| area | numeric(12,2) | no | > 0 | |
| area_unit | text | no | check in (sq_ft, sq_yd) | |
| dimensions / facing | text | yes | | |
| base_price_paise | bigint | no | ≥ 0 | |
| status | text | no | check in (available, reserved, blocked, booked, sold) | Sales-linked statuses change only through bookings |
| floor_plan_file_id | uuid | yes | → files | |
| attributes | jsonb | no | default '{}' | |

Index `(org_id, business_unit_id, status, base_price_paise)` for matching.

### 91. property_unit_events — availability and pricing history
**T K**. `unit_id →`, `from_status`, `to_status`, `from_price_paise`, `to_price_paise`, `reason text`
(Imported through CSV, Reserved from Q-1004 …), `booking_id → null`, `actor_user_id`, `occurred_at`.

### 92. lead_property_requirements
**T**, PK `(org_id, lead_id)`. `transaction check in (buy, rent)`, `property_type`, `locations text[]`,
`budget_min_paise`, `budget_max_paise` (≥ min, required), `bhk`, `min_area numeric(12,2)`, `facing`, `amenities text[]`,
`possession_by date`, `timeline text`, `financing text`, `visit_preference text`, `intent smallint 0–100`,
`evidence text`, **A V**.

### 93. property_shortlists
PK `(org_id, lead_id, unit_id)`; `added_by`, `added_at`.

### 94. site_visits
**T B K A V**. `lead_id →`, `unit_id →`, `project_id →`, `agent_user_id →`, `location text`, `status check in
(link_ready, confirmed, completed, cancelled, no_show)`, `confirmed_slot_id → site_visit_slots null`,
`feedback text`, `share_link_id → share_links`, `task_id → tasks null`, `completed_at`.

### 95. site_visit_slots
**T K**. `visit_id →`, `agent_user_id` (denormalised for the constraint), `starts_at`, `ends_at`
(default starts + 1 h), `status check in (offered, confirmed, released)`.
`exclude using gist (org_id with =, agent_user_id with =, tstzrange(starts_at, ends_at) with &&) where
(status = 'confirmed')` — no double booking. Working-hours check stays in the service (agent profile hours).
