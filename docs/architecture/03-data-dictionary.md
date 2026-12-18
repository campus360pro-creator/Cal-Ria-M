# Data dictionary · part 1 — index, platform, tenancy, access, configuration

> **Revalidated 18 Dec 2026.** This document is part of the baseline. Items changed by the revalidation are marked inline with their register id; see the [corrections register](12-corrections-register.md) and [database audit](09-database-audit.md). Where this page and the audit disagree, the audit wins.

Parts: **1 (this)** · [2 CRM, scheduling, calling, communications](03b-data-dictionary-crm.md) ·
[3 catalogue, quotations, commerce, operations, real estate](03c-data-dictionary-revenue.md) ·
[4 marketing, integrations, automation, knowledge, assistant, files, infrastructure](03d-data-dictionary-platform-services.md)

Column conventions **T B K A V S** are defined in the [database design](02-database-design.md#2-schemas-and-conventions)
and are not repeated below. "→" means foreign key. Composite tenant FKs are implied for every `→` inside `app`.
"UI" cites the screen that needs the table.

## Table index

| # | Table | Schema | Conventions | Module | UI that needs it |
| --- | --- | --- | --- | --- | --- |
| 1 | partners | platform | K A | platform | (reserved: agency/reseller) |
| 2 | tenants | platform | K A | platform | Platform → Organisations, onboarding |
| 3 | plans | platform | K A | platform | Platform → Plans, Subscription |
| 4 | features | platform | — | platform | Platform → Entitlements |
| 5 | plan_entitlements | platform | — | platform | Plans, Subscription limits |
| 6 | org_subscriptions | platform | K A | billing | Subscription and usage, Administration → Subscription |
| 7 | tenant_entitlement_overrides | platform | A | platform | Platform → Entitlements |
| 8 | support_requests | platform | K A | platform | Platform → Support |
| 9 | platform_settings | platform | A | platform | Platform → Preferences |
| 10 | platform_staff | platform | A | platform | Super Admin role |
| 11 | service_clients | platform | K A | platform | AI service / webhooks (machine auth) |
| 12 | users | platform | K A | identity | Sign in, sign up, profile |
| 13 | user_sessions | platform | K | identity | Sign in, session timeout |
| 14 | auth_tokens | platform | K | identity | Forgot/reset password, invitations, email verification |
| 15 | permissions | platform | — | access | Permission matrix |
| 16 | industry_templates | platform | K A | configuration | Business type switcher, Industry tab, onboarding, Platform → Templates |
| 17 | industry_template_segments | platform | K | configuration | Sub-industry (qualification setup, onboarding) |
| 18 | industry_template_stages | platform | K | configuration | Industry preview, onboarding review |
| 19 | industry_template_fields | platform | K | configuration | Industry preview |
| 20 | industry_template_questions | platform | K | configuration | Qualification defaults |
| 21 | document_template_presets | platform | K | quotations | Quotation template gallery (starter templates) |
| 22 | org_policies | app | T A V | access | Security and data |
| 23 | business_units | app | T K A V S | org | Business type switcher, Workspace settings, onboarding |
| 24 | branches | app | T K A V S | org | (reserved: branch scope and reporting) |
| 25 | business_unit_branches | app | T | org | — |
| 26 | departments | app | T K A | org | Administration → Teams (department) |
| 27 | teams | app | T K A S | org | Administration → Teams |
| 28 | team_members | app | T A | org | Teams member counts |
| 29 | memberships | app | T K A V | access | Members, invitations, owners everywhere |
| 30 | roles | app | T K A V | access | Permission matrix, demo role |
| 31 | role_permissions | app | T A | access | Permission matrix |
| 32 | role_assignments | app | T K A | access | Members role, business-unit scoped users |
| 33 | agent_profiles | app | T B K A V | access | Real estate → Agents & team; call desk routing |
| 34 | channel_partners | app | T B K A V S | access | Agents & team (channel partner) |
| 35 | business_unit_modules | app | T B A | configuration | Settings → Navigation, Modules |
| 36 | business_unit_settings | app | T B A V | configuration | Workspace, Dashboards, Notifications, quote defaults, approval rules, matching weights, assignment strategy |
| 37 | pipelines | app | T B K A V S | configuration | Pipelines, board |
| 38 | pipeline_stages | app | T K A V | configuration | Pipelines, stage strip, stage dialog |
| 39 | field_definitions | app | T B K A V S | configuration | Data model → custom fields, form layout |
| 40 | custom_object_definitions | app | T B K A S | configuration | Data model → custom objects |
| 41 | qualification_question_sets | app | T B K A V | qualification | Configure qualification questions |
| 42 | qualification_questions | app | T K A | qualification | Qualification form, lead requirements |
| 43 | message_templates | app | T B K A V S | communications | Settings → Communications, inbox templates, rule templates |
| 44 | number_sequences | app | T B A | configuration | Quote / booking / receipt numbers |
| 45 | saved_views | app | T B K A V S | crm | Saved views (leads, quotations) |
| 46 | record_favourites | app | T A | crm | Favourites (profile menu, lead star) |
| 47–72 | CRM, qualification, scheduling, calling, communications | app | | | [part 2](03b-data-dictionary-crm.md) |
| 73–95 | Catalogue, quotations, commerce, operations, real estate | app | | | [part 3](03c-data-dictionary-revenue.md) |
| 96–121 | Marketing, integrations, automation, research, knowledge, assistant, files, notifications, metering, audit, outbox, idempotency | app/audit | | | [part 4](03d-data-dictionary-platform-services.md) |

Total: **121 tables** (21 platform, 99 app, 1 audit) plus five reserved tables created only with their feature.

---

## Platform

### 1. platform.partners — agency / reseller
> **Deferred (C-12)** — no agency screen.
| Column | Type | Null | Default | Constraints / index | Meaning |
| --- | --- | --- | --- | --- | --- |
| name | text | no | | unique (lower(name)) | Partner name |
| status | text | no | 'active' | check in (active, suspended) | |
| contact_email | citext | yes | | | Support contact |
| commission_pct | numeric(5,2) | yes | | check 0–100 | Reseller share |

### 2. orgs
| Column | Type | Null | Default | Constraints / index | Meaning |
| --- | --- | --- | --- | --- | --- |
| partner_id | uuid | yes | | → partners | Onboarding partner |
| legal_name | text | no | | | Registered business name ("Business name" in onboarding) |
| display_name | text | no | | | Name shown in the UI |
| slug | citext | no | | unique | URL-safe identifier |
| company_type | text | yes | | check in (private_limited, partnership, sole_proprietor, non_profit, other) | Onboarding "Company type" |
| status | text | no | 'trial' | check in (trial, active, suspended, closed) | Platform → tenant status |
| country_code | char(2) | no | 'IN' | | |
| default_timezone | text | no | 'Asia/Kolkata' | | |
| default_locale | text | no | 'en-IN' | | |
| default_currency | char(3) | no | 'INR' | | |
| gstin | text | yes | | check format | Tax registration |
| data_region | text | no | 'ap-south-1' | | Residency for storage |
| closed_at | timestamptz | yes | | | Offboarding |

### 3. platform.plans
| Column | Type | Null | Default | Constraints | Meaning |
| --- | --- | --- | --- | --- | --- |
| code | text | no | | unique | starter, growth, business, enterprise |
| name | text | no | | | |
| description | text | yes | | | "For a single sales team" |
| seat_limit | int | yes | | ≥ 0 | Member seats (null = unlimited) |
| record_limit | int | yes | | ≥ 0 | Lead records |
| monthly_price_paise | bigint | no | 0 | ≥ 0 | List price |
| trial_days | int | no | 60 | ≥ 0 | |
| active | boolean | no | true | | |

### 4. platform.features
| Column | Type | Null | Default | Constraints | Meaning |
| --- | --- | --- | --- | --- | --- |
| key | text | no | | **PK** | ai_copilot, automation, research, voice_studio, lead_intelligence, advanced_analytics, real_estate, calling_minutes … |
| name | text | no | | | |
| kind | text | no | | check in (boolean, limit, metered) | |

### 5. platform.plan_entitlements
| Column | Type | Null | Default | Constraints | Meaning |
| --- | --- | --- | --- | --- | --- |
| plan_id | uuid | no | | PK part, → plans | |
| feature_key | text | no | | PK part, → features | |
| enabled | boolean | no | true | | |
| limit_value | bigint | yes | | | For limit/metered features |

### 6. platform.org_subscriptions
| Column | Type | Null | Default | Constraints / index | Meaning |
| --- | --- | --- | --- | --- | --- |
| org_id | uuid | no | | → tenants; partial unique (org_id) where status in (trial, active) | |
| plan_id | uuid | no | | → plans | |
| status | text | no | | check in (trial, active, past_due, cancelled) | |
| customer_category | text | yes | | | "Early Access" |
| trial_ends_at | timestamptz | yes | | | |
| current_period_start / current_period_end | timestamptz | yes | | | |
| monthly_price_paise | bigint | no | | ≥ 0 | Negotiated price |
| onboarding_fee_paise | bigint | no | 0 | ≥ 0 | |
| discount_pct | numeric(5,2) | no | 0 | 0–100 | |
| referral_code | text | yes | | | Referral attribution |
| cancelled_at | timestamptz | yes | | | |

### 7. platform.tenant_entitlement_overrides
> **Deferred (C-12)** — entitlements are platform-wide switches; `features.default_enabled` added.
PK `(org_id, feature_key)`; columns `enabled boolean`, `limit_value bigint`, `reason text`, `expires_at timestamptz`.

### 8. platform.support_requests
| Column | Type | Null | Default | Constraints | Meaning |
| --- | --- | --- | --- | --- | --- |
| org_id | uuid | no | | → tenants, index | Requesting organisation |
| title | text | no | | length 1–200 | |
| description | text | yes | | | |
| status | text | no | 'open' | check in (open, investigating, resolved) | |
| priority | text | no | 'normal' | check in (low, normal, high, urgent) | |
| raised_by_user_id / assigned_to_user_id | uuid | yes | | → users | |
| resolved_at | timestamptz | yes | | | |

Tenant members may read their own requests through a platform endpoint filtered by `org_id`.

### 9. platform.platform_settings
PK `key text`; `value jsonb not null` (e.g. `support_email`, `maintenance_mode`).

### 10. platform.platform_staff
PK `user_id → users`; `role text check in (super_admin, support, billing)`; `active boolean`.

### 11. platform.service_clients
> **Dropped (C-12)** — service token + per-call tokens (voice-ai design); tenant API keys use `api_keys`.
`name text unique`, `kind text check in (ai_service, webhook_relay, internal_job)`, `key_hash text` (argon2id),
`scopes text[]`, `active boolean`, `last_used_at timestamptz`, `rotated_at timestamptz`. Machine identities only.

### 12. platform.users
> **Implemented in voice-ai (C-03)** — scrypt hash, `token_version`; add `phone_e164`, `email_verified_at`, `preferences jsonb` (C-21); `failed_logins`, `theme`, `mfa_secret_enc` not needed.
| Column | Type | Null | Default | Constraints / index | Meaning |
| --- | --- | --- | --- | --- | --- |
| email | citext | no | | unique | Work email (sign-in) |
| phone_e164 | text | yes | | unique where not null | OTP sign-in later |
| full_name | text | no | | | |
| password_hash | text | yes | | | argon2id; null for SSO-only |
| email_verified_at | timestamptz | yes | | | |
| status | text | no | 'active' | check in (active, locked, disabled) | |
| failed_logins | int | no | 0 | | Lockout |
| last_login_at | timestamptz | yes | | | |
| locale / theme | text | yes | | | Profile menu theme, language |
| mfa_secret_enc | bytea | yes | | | Reserved |

### 13. platform.user_sessions
> **Dropped (C-11)** — HMAC session token + token version + Redis denylist.
`user_id → users`, `active_org_id → tenants`, `refresh_token_hash text unique`, `created_at`, `expires_at`,
`last_seen_at`, `revoked_at`, `replaced_by uuid` (rotation chain), `ip inet`, `user_agent text`.
Index `(user_id) where revoked_at is null`.

### 14. platform.auth_tokens
> **Revised (C-10)** — purposes `verify_email`, `reset_password`; invitations use the new `invitations` table.
`user_id uuid null`, `email citext not null`, `purpose text check in (verify_email, reset_password, invitation, magic_link)`,
`token_hash text unique`, `org_id uuid null` (invitation), `expires_at`, `consumed_at`.

### 15. platform.permissions
> **Dropped (C-09)** — module/level catalogue lives in `packages/contracts` (`Module`, `Level`).
PK `key text` (e.g. `leads.read`); `module text`, `description text`, `allowed_scopes text[]` (subset of own, team,
business_unit, tenant). Full catalogue: [API inventory](05-api-inventory.md#permission-catalogue).

### 16. platform.industry_templates — business type catalogue
| Column | Type | Null | Default | Constraints | Meaning |
| --- | --- | --- | --- | --- | --- |
| key | text | no | | unique | general, real, interiors, education, health, loans, auto, services, retail, travel, recruitment, finance, security, events, creative, custom |
| name | text | no | | | "Real estate" |
| summary | text | yes | | | Switcher subtitle ("Projects, site visits and bookings") |
| terminology | jsonb | no | | schema: lead, deal, catalog, booking, appointment | Record names used in labels |
| metric_labels | jsonb | no | | [string, string] | Dashboard KPI labels |
| default_modules | text[] | no | | | Module keys enabled on creation |
| handover_label | text | no | | | "Interior project" |
| quote_scope | text | yes | | | "Materials, labour and installation" |
| default_document_preset | text | yes | | → document_template_presets.key | Recommended quotation template |
| version | int | no | 1 | | Business units record the version they were created from |
| status | text | no | 'active' | check in (draft, active, retired) | |

### 17–20. Template children (platform)
| Table | Columns |
| --- | --- |
| industry_template_segments | `template_id →`, `key`, `name` (e.g. "Open ventures"), `segment_question text`, `position int`; unique (template_id, key) |
| industry_template_stages | `template_id →`, `position int`, `name`, `category text check in (open, won, lost, on_hold)`, `probability_pct numeric(5,2)`; unique (template_id, position) |
| industry_template_fields | `template_id →`, `entity_type text default 'lead'`, `key`, `label`, `data_type`, `required bool`, `options jsonb`, `position`; unique (template_id, entity_type, key) |
| industry_template_questions | `template_id →`, `segment_id → segments null`, `key`, `label`, `required bool`, `position` |

### 21. platform.document_template_presets
> **Dropped → code constant (C-12).**
`key text unique` (professional, real-estate, interiors, construction, education, healthcare, events, retail, agency,
quick), `name`, `fit text`, `layout jsonb` (color, typeface, logo position, header, footer, terms, show_tax, signature).

---

## Tenancy and organisation (`app`)

### 22. org_policies — Security and data screen
PK `org_id`. `approval_limit_paise bigint ≥ 0`, `retention_days int ≥ 1 default 90`, `session_minutes int ≥ 5 default 30`,
`link_expiry_days int ≥ 1 default 30`, `document_access text check in (owners, assigned_team)`,
`require_consent bool default true`, `allow_integrations bool default false`.

### 23. business_units — one operating business type
| Column | Type | Null | Default | Constraints / index | Meaning |
| --- | --- | --- | --- | --- | --- |
| industry_template_id | uuid | no | | → platform.industry_templates | Business type |
| industry_template_version | int | no | | | Seeded version |
| segment_id | uuid | yes | | → industry_template_segments | Sub-industry |
| name | text | no | | unique (org_id, lower(name)) where deleted_at is null | Internal name |
| display_name | text | yes | | | "Display name" / brand on documents and portal |
| code | text | no | | unique (org_id, code) | Used in numbering |
| status | text | no | 'active' | check in (active, archived) | |
| timezone / locale | text | no | tenant default | | Workspace → regional format |
| currency | char(3) | no | 'INR' | | |
| business_contact | text | yes | | | Quotation branding contact |
| logo_file_id | uuid | yes | | → files | Brand logo |
| sensitive_data | boolean | no | false | | Healthcare/finance: stricter document access and retention |

### 24–28. Org structure
> **Revised (C-12)** — `departments` and `team_members` dropped: `teams.department text`, `memberships.team_id`.
| Table | Columns |
| --- | --- |
| branches | `name`, `code` (unique per tenant), `address jsonb`, `city`, `state`, `pincode`, `phone_e164`, `gstin`, `status` |
| business_unit_branches | PK `(org_id, business_unit_id, branch_id)` |
| departments | `name` unique (org_id, lower(name)) — Teams screen "Department" |
| teams | `department_id →`, `business_unit_id → null`, `name` unique (org_id, lower(name)) |
| team_members | PK `(org_id, team_id, membership_id)`, `team_role text check in (lead, member)` |

## Access

### 29. memberships
> **Implemented in voice-ai** — PK `(org_id, user_id)`, `role_id`, `team_id`, `status`. Invitations moved to `invitations` (C-10); add `all_business_units` + `membership_business_units` (C-09).
| Column | Type | Null | Default | Constraints / index | Meaning |
| --- | --- | --- | --- | --- | --- |
| user_id | uuid | yes | | → platform.users; unique (org_id, user_id) | Null while invited |
| invited_email | citext | yes | | unique (org_id, invited_email) where status = 'invited' | Invitation target |
| display_name | text | no | | | Shown as owner/agent |
| status | text | no | 'invited' | check in (invited, active, suspended, removed) | Members table status |
| job_title / employee_code | text | yes | | | |
| phone_e164 | text | yes | | | Owner WhatsApp mapping, agent calls |
| invited_by | uuid | yes | | → memberships | |
| joined_at | timestamptz | yes | | | |

### 30–32. Roles
> **Revised (C-09)** — keep voice-ai `roles.permissions {module: none/view/edit/manage}` + `data_scope`; `role_permissions` and `role_assignments` dropped.
| Table | Columns |
| --- | --- |
| roles | `key text` (owner, admin, manager, executive, viewer, custom-*), `name`, `description`, `is_system bool`; unique (org_id, key) |
| role_permissions | PK `(org_id, role_id, permission_key)`, `scope text` check in allowed scopes of the permission |
| role_assignments | `membership_id →`, `role_id →`, `business_unit_id → null` (null = all units), `branch_id → null`; unique (org_id, membership_id, role_id, coalesce(business_unit_id), coalesce(branch_id)) |

Invariant (deferred constraint trigger): each tenant keeps at least one active membership with the `owner` role.

### 33. agent_profiles — routing attributes of a member in one unit
`membership_id →` (unique per unit), `languages text[]`, `service_locations text[]`, `project_ids uuid[]`
(real-estate project assignment), `working_hours tstzrange`-free representation: `work_start time`, `work_end time`,
`work_days smallint[]`, `max_open_leads int ≥ 0`, `available bool`, `commission_pct numeric(5,2)`,
`channel_partner_id → null`.

### 34. channel_partners
> **Deferred (C-12)** — `agent_profiles.partner_name text`.
`name`, `contact_name`, `phone_e164`, `email`, `commission_pct numeric(5,2)`, `status`.

## Configuration

### 35. business_unit_modules
PK `(org_id, business_unit_id, module_key)`; `enabled bool`, `nav_alias text`, `position int`.
`module_key` check in the module registry (dashboard, leads, deals, contacts, companies, tasks, calendar, catalog,
quotes, bookings, payments, inbox, marketing, analytics, intelligence, research, agents, voice, automation, knowledge,
real_estate). `dashboard` and `leads` cannot be disabled (check).

### 36. business_unit_settings — validated configuration blobs
PK `(org_id, business_unit_id, key)`; `value jsonb not null`, **V**, `updated_by`. Each key has a Zod schema in
`packages/contracts`; the API rejects unknown keys.

| key | Shape (UI) |
| --- | --- |
| `regional` | brand display name, timezone, locale (Workspace) |
| `dashboard.widgets` | ordered widget keys (Dashboards) |
| `notifications.defaults` | assignments, reminders, weekly digest (Notifications) |
| `quotes.defaults` | default template id, brand name/contact/logo file (Branding → Save as workspace defaults) |
| `quotes.approval` | owner review threshold paise, require below-cost reason (Approval rules drawer) |
| `leads.assignment` | strategy (round_robin, workload, project, location, language, manual) (Agents & team) |
| `real_estate.matching` | weights budget/location/type/requirements (Scoring rules) |
| `calling.defaults` | default language, consent text, retry policy |

### 37–38. pipelines, pipeline_stages
| Table | Columns |
| --- | --- |
| pipelines | `entity_type text default 'lead'`, `name`, `is_default bool` (partial unique one default per unit and entity) |
| pipeline_stages | `pipeline_id →`, `name` unique (pipeline_id, lower(name)), `position int` unique (pipeline_id, position) deferrable, `category text check in (open, won, lost, on_hold)`, `probability_pct numeric(5,2)`, `color text` |

Removing a stage requires a target stage; the service moves leads and writes stage history in one transaction
(Pipelines → Remove asks the same today).

### 39. field_definitions
| Column | Type | Null | Default | Constraints | Meaning |
| --- | --- | --- | --- | --- | --- |
| entity_type | text | no | 'lead' | check in (lead, contact, account, task, booking, property_unit) | |
| key | text | no | | unique (org_id, business_unit_id, entity_type, key) where deleted_at is null; slug | JSONB key |
| label | text | no | | unique per unit/entity (lower) | |
| data_type | text | no | | check in (text, number, date, select, multiselect, boolean, currency, phone, email, url) | |
| options | jsonb | yes | | required when select types | |
| required | boolean | no | false | | |
| visible | boolean | no | true | required ⇒ visible | Form layout switch |
| position | int | no | | | Form layout order |
| validation | jsonb | yes | | | min/max/regex |
| origin | text | no | 'custom' | check in (template, custom) | |

### 40. custom_object_definitions
`name` unique per unit, `related_entity text check in (lead, contact, account, deal)`, `fields jsonb`. Records for
custom objects are out of scope until the UI supports them (reserved table `custom_object_records`).

### 41–42. qualification_question_sets, qualification_questions
| Table | Columns |
| --- | --- |
| qualification_question_sets | `segment_id → null`, `version int`, `active bool` (one active per unit) |
| qualification_questions | `set_id →`, `key`, `label`, `required bool`, `answer_type text default 'text'`, `position` |

Answers reference question ids, so editing questions creates a new set version and old answers stay readable.

### 43. message_templates
`name`, `channel text check in (email, whatsapp, sms, website_chat, voice)`, `language`, `subject`, `body`,
`variables text[]` (parsed `{{first_name}}`), `status text check in (draft, approved, provider_pending, rejected)`,
`provider_template_id text`, `purpose text` (reply, follow_up, reminder, rule, campaign).

### 44. number_sequences
PK `(org_id, business_unit_id, doc_type)`; `prefix text` ("Q-"), `next_value bigint` (row-locked increment).

### 45. saved_views
`membership_id →` (owner), `entity_type text` (lead, quote, task, contact…), `name`, `filters jsonb`, `columns text[]`,
`sort jsonb`, `shared bool`; unique (membership_id, entity_type, lower(name)) where deleted_at is null.

### 46. record_favourites
PK `(org_id, membership_id, entity_type, entity_id)`; `created_at`. "Recent records" live in Redis
(`recent:{tenant}:{membership}`, capped list of 10).
