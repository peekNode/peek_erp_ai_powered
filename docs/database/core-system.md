<!-- Written by generate.js. Change describe.js instead of this file. -->
# Core system database

Who may use the app and how it is set up: businesses, branches, users, roles, settings and the subscription. Owned by the `core-system` service.

Database `peek_erp_core_system`, schema `public`, 27 tables. [Back to the overview](README.md)

- **→** link enforced by the database (solid line) · **⇢** link kept correct by the app only (dashed line)
- Diagrams show keys and main columns; the tables below them show everything.

| Area | Tables |
|---|---|
| [Businesses, branches and users](#businesses-branches-and-users) | [business](#business), [branches](#branches), [users](#users), [user_security](#user_security), [tokens](#tokens), [branch_customer_display](#branch_customer_display), [branch_customer_promotion](#branch_customer_promotion) |
| [Roles and permissions](#roles-and-permissions) | [roles](#roles), [permissions](#permissions), [role_permissions](#role_permissions), [user_roles](#user_roles), [permission_groups](#permission_groups), [group_permissions](#group_permissions), [role_groups](#role_groups), [roles_hierarchy](#roles_hierarchy) |
| [Settings](#settings) | [settings_category](#settings_category), [settings](#settings), [business_setting](#business_setting), [branch_setting](#branch_setting), [user_setting](#user_setting), [setting_audit_log](#setting_audit_log) |
| [Subscription and payments](#subscription-and-payments) | [subscription_plan](#subscription_plan), [subscription](#subscription), [payment](#payment), [card](#card) |
| [Public website](#public-website) | [contact_requests](#contact_requests) |
| [Technical](#technical) | [SequelizeMeta](#sequelizemeta) |

## Businesses, branches and users

One business has many branches. A user gets a role through `user_roles`, either for one branch or, without a branch, for the whole business.

```mermaid
erDiagram
  business {
    uuid uuid PK
    varchar business_code UK
    varchar name
    varchar industry_type
    varchar postal_code
  }
  business ||--o{ branches : "business_uuid"
  branches {
    uuid uuid PK
    varchar branch_code UK
    uuid business_uuid FK
    varchar name
    enum branch_type
    varchar postal_code
    enum status
  }
  business |o--o{ users : "business_uuid"
  users {
    uuid uuid PK
    varchar user_code
    enum account_type
    enum status
    uuid business_uuid FK
  }
  users ||--o| user_security : "user_uuid"
  users ||--o{ user_security : "created_by"
  users |o--o{ user_security : "updated_by"
  user_security {
    uuid uuid PK
    uuid user_uuid FK, UK
    uuid created_by FK
    uuid updated_by FK
  }
  users ||--o{ tokens : "user_id"
  users ||--o{ tokens : "created_by"
  users |o--o{ tokens : "updated_by"
  tokens {
    uuid uuid PK
    enum token_type
    uuid user_id FK
    varchar name
    uuid created_by FK
    uuid updated_by FK
  }
  branch_customer_display {
    uuid uuid PK
  }
  branch_customer_promotion {
    uuid uuid PK
  }
```

#### business

A company that uses Peek ERP. Everything else belongs to exactly one business.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `business_code` | varchar(30) | yes | unique | Readable number |
| `name` | varchar(150) | yes |  | Name |
| `legal_name` | varchar(200) | yes |  | Registered name |
| `registration_number` | varchar(100) |  |  | Company registration |
| `tax_id` | varchar(100) |  |  | Tax number |
| `industry_type` | varchar(100) |  |  | Kind of business |
| `default_currency` | varchar(10) | yes |  | Currency of all amounts, e.g. LKR |
| `financial_year_start` | date | yes |  | First day of the financial year |
| `logo_url` | varchar(255) |  |  | Logo |
| `website` | varchar(150) |  |  | Web address |
| `phone` | varchar(20) |  |  | Phone number |
| `email` | varchar(150) |  |  | Email address |
| `address_line_1` | varchar(200) | yes |  | Address |
| `address_line_2` | varchar(200) |  |  | Address, second line |
| `city` | varchar(100) | yes |  | City |
| `state` | varchar(100) |  |  | Province or state |
| `country` | varchar(100) | yes |  | Country |
| `postal_code` | varchar(20) |  |  | Postal code |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: unique `(business_code)` · `(country, city)` · `(default_currency)` · `(tax_id)`

#### branches

A shop, warehouse or office of a business.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `branch_code` | varchar(30) | yes | unique | Readable number |
| `business_uuid` | uuid | yes | → [business](#business), deleted with it | Business it belongs to |
| `name` | varchar(150) | yes |  | Name |
| `branch_type` | enum |  |  | Kind of branch: `main_branch`, `sub_branch`, `warehouse`, `others` |
| `is_head_office` | boolean | yes |  | The main branch |
| `phone` | varchar(20) |  |  | Phone number |
| `email` | varchar(150) |  |  | Email address |
| `timezone` | varchar(50) |  |  | Time zone |
| `latitude` | numeric(10,8) |  |  | Position |
| `longitude` | numeric(11,8) |  |  | Position |
| `address_line_1` | varchar(200) | yes |  | Address |
| `address_line_2` | varchar(200) |  |  | Address, second line |
| `city` | varchar(100) | yes |  | City |
| `state` | varchar(100) |  |  | Province or state |
| `country` | varchar(100) | yes |  | Country |
| `postal_code` | varchar(20) |  |  | Postal code |
| `status` | enum | yes |  | Present state: `active`, `inactive` |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(branch_code)` · unique `(branch_code)` · `(business_uuid)` · `(business_uuid, status)` · `(status)`

#### users

A person who can log in. Passwords are in `user_security`.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `user_code` | varchar(30) | yes |  | Readable number |
| `username` | varchar(50) | yes |  | Login name |
| `email` | varchar(150) | yes |  | Email address |
| `first_name` | varchar(100) | yes |  | First name |
| `last_name` | varchar(100) | yes |  | Last name |
| `account_type` | enum | yes |  | Kind of account: `internal`, `external`, `system` |
| `status` | enum | yes |  | Present state: `active`, `inactive`, `locked` |
| `is_deleted` | boolean | yes |  | Deleted, but kept |
| `phone` | varchar(30) |  |  | Phone number |
| `business_uuid` | uuid |  | → [business](#business), emptied when it is deleted | Business of the user, empty for platform staff |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(business_uuid)` · unique `(email)` · unique `(user_code)` · unique `(username)`

#### user_security

Login secrets and lockout of one user. Never shown in the app.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `user_uuid` | uuid | yes | unique<br>→ [users](#users), deleted with it | The user |
| `password_hash` | varchar(255) | yes |  | Password, hashed |
| `pin_hash` | varchar(255) |  |  | PIN, hashed |
| `password_changed_at` | timestamptz |  |  | Last change |
| `two_factor_enabled` | boolean | yes |  | Second login step is on |
| `two_factor_secret` | text |  |  | Secret for the authenticator app, encrypted with `ENCRYPTION_KEY` |
| `two_factor_recovery_codes` | json |  |  | Emergency codes |
| `last_failed_login_attempt` | timestamptz |  |  | Last wrong password |
| `failed_login_count` | integer | yes |  | Wrong passwords in a row |
| `lockout_until` | timestamptz |  |  | Blocked until |
| `last_login_at` | timestamptz |  |  | Last login |
| `last_logout_at` | timestamptz |  |  | Last logout |
| `last_password_changed_at` | timestamptz |  |  | Last change |
| `password_change_required` | boolean | yes |  | Must choose a new password |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(failed_login_count)` · `(lockout_until)` · `(password_change_required)` · `(two_factor_enabled)` · unique `(user_uuid)` · `(user_uuid)`

#### tokens

Login sessions and API keys. Only a hash of the token is stored.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `token_id` | varchar(100) | yes | unique | Public part of the token |
| `token` | text | yes |  | Hash of the token |
| `token_type` | enum | yes |  | Kind of token: `access`, `refresh`, `api_key`, `personal_access`, `others` |
| `user_id` | uuid | yes | → [users](#users), deleted with it | The user |
| `name` | varchar(100) |  |  | Name given by the user |
| `description` | varchar(255) |  |  | Free text |
| `scopes` | json |  |  | What it may be used for |
| `expires_at` | timestamptz |  |  | Valid until |
| `revoked_at` | timestamptz |  |  | When it was cancelled |
| `last_used_at` | timestamptz |  |  | Last use |
| `ip_address` | varchar(45) |  |  | Where it was created |
| `user_agent` | varchar(255) |  |  | Browser or device |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(expires_at)` · `(revoked_at)` · `(token_id)` · unique `(token_id)` · `(token_type)` · `(user_id)` · `(user_id, token_type, revoked_at, expires_at)`

#### branch_customer_display

The second screen that shows the customer the bill, one per branch.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `branch_uuid` | uuid | yes | unique | Branch it belongs to |
| `enabled` | boolean | yes |  | Screen is on |
| `branding_image_url` | varchar(500) |  |  | Picture when no bill is open |
| `carousel_interval_ms` | integer | yes |  | Time per promotion picture |

Standard columns: `created_at`, `updated_at`, `deleted_at`, `created_by`, `updated_by`, `deleted_by`

Indexes: unique `(branch_uuid)` · `(branch_uuid, enabled)`

#### branch_customer_promotion

Promotion pictures for that screen.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `branch_uuid` | uuid | yes |  | Branch it belongs to |
| `image_url` | varchar(500) | yes |  | The picture |
| `is_active` | boolean | yes |  | Off = kept, but not usable |
| `sort_order` | integer | yes |  | Order on the screen |

Standard columns: `created_at`, `updated_at`, `deleted_at`, `created_by`, `updated_by`, `deleted_by`

Indexes: `(branch_uuid, is_active, sort_order)`

## Roles and permissions

A permission code reads `LAYER:MODULE:RESOURCE:ACTION`, for example `BACKEND:RETAIL:SALES:CREATE`. The gateway checks it on every request.

```mermaid
erDiagram
  business |o--o{ roles : "business_uuid"
  roles {
    uuid uuid PK
    varchar role_code UK
    varchar name
    enum role_type
    uuid business_uuid FK
  }
  permissions {
    uuid uuid PK
    varchar permission_code UK
  }
  roles ||--o{ role_permissions : "role_uuid"
  permissions ||--o{ role_permissions : "permission_uuid"
  role_permissions {
    uuid uuid PK
    uuid role_uuid FK
    uuid permission_uuid FK
  }
  users ||--o{ user_roles : "user_uuid"
  roles ||--o{ user_roles : "role_uuid"
  branches |o--o{ user_roles : "branch_uuid"
  user_roles {
    uuid uuid PK
    uuid user_uuid FK
    uuid role_uuid FK
    uuid branch_uuid FK
  }
  permission_groups {
    uuid uuid PK
    varchar name UK
  }
  permission_groups ||--o{ group_permissions : "group_uuid"
  permissions ||--o{ group_permissions : "permission_uuid"
  group_permissions {
    uuid uuid PK
    uuid group_uuid FK
    uuid permission_uuid FK
  }
  roles ||--o{ role_groups : "role_uuid"
  permission_groups ||--o{ role_groups : "group_uuid"
  role_groups {
    uuid uuid PK
    uuid role_uuid FK
    uuid group_uuid FK
  }
  roles ||--o{ roles_hierarchy : "parent_role_uuid"
  roles ||--o{ roles_hierarchy : "child_role_uuid"
  roles_hierarchy {
    uuid uuid PK
    uuid parent_role_uuid FK
    uuid child_role_uuid FK
  }
```

#### roles

A set of permissions, such as Owner or Cashier. Without a business it is a standard role for everyone.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `role_code` | varchar(50) | yes | unique | Short name |
| `name` | varchar(100) | yes |  | Name |
| `description` | varchar(255) |  |  | Free text |
| `role_type` | enum | yes |  | Kind of role: `system`, `super_admin`, `admin`, `owner`, `branch_manager`, `custom` |
| `priority` | integer |  |  | Rank, a lower number has more authority |
| `is_active` | boolean | yes |  | Off = kept, but not usable |
| `business_uuid` | uuid |  | → [business](#business), deleted with it | Business that made it, empty for standard roles |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(business_uuid)` · `(is_active)` · unique `(role_code)`

#### permissions

Everything that can be allowed.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `permission_code` | varchar(100) | yes | unique | Full code |
| `module` | varchar(100) | yes |  | Part of the app |
| `resource` | varchar(100) | yes |  | What it is about |
| `action` | varchar(50) | yes |  | What may be done |
| `description` | varchar(255) |  |  | Free text |
| `is_active` | boolean | yes |  | Off = kept, but not usable |
| `is_deleted` | boolean | yes |  | Deleted, but kept |
| `layer` | varchar(50) | yes |  | `BACKEND` (data) or `FRONTEND` (pages) |

Standard columns: `created_at`, `created_by`, `updated_at`, `updated_by`, `deleted_at`, `deleted_by`

Indexes: `(layer)` · `(module, resource, action)` · unique `(permission_code)`

#### role_permissions

Which permissions a role has.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `role_uuid` | uuid | yes | → [roles](#roles), deleted with it | The role |
| `permission_uuid` | uuid | yes | → [permissions](#permissions), deleted with it | The permission |

Standard columns: `created_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(permission_uuid)` · `(role_uuid)` · `(role_uuid, permission_uuid)` · unique `(role_uuid, permission_uuid)`

#### user_roles

Which role a user has, and where.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `user_uuid` | uuid | yes | → [users](#users), deleted with it | The user |
| `role_uuid` | uuid | yes | → [roles](#roles), deleted with it | The role |
| `branch_uuid` | uuid |  | → [branches](#branches), emptied when it is deleted | Only for this branch; empty = whole business |
| `assigned_at` | timestamptz | yes |  | Since when |
| `assigned_by` | uuid | yes |  | Who gave it |
| `expires_at` | timestamptz |  |  | Ends on |
| `is_active` | boolean | yes |  | Off = kept, but not usable |
| `is_deleted` | boolean | yes |  | Deleted, but kept |

Standard columns: `created_at`, `updated_at`

Indexes: `(branch_uuid)` · `(role_uuid)` · `(user_uuid)` · `(user_uuid, is_active, expires_at)` · `(user_uuid, role_uuid, branch_uuid)` · unique `(user_uuid, role_uuid, branch_uuid)`

#### permission_groups

A named bundle of permissions, to give several at once.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `name` | varchar(120) | yes | unique | Name |
| `description` | varchar(255) |  |  | Free text |

Standard columns: `created_at`, `updated_at`, `deleted_at`

Indexes: `(name)` · unique `(name)`

#### group_permissions

Permissions in a bundle.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `group_uuid` | uuid | yes | → [permission_groups](#permission_groups), deleted with it | The permission group |
| `permission_uuid` | uuid | yes | → [permissions](#permissions), deleted with it | The permission |

Standard columns: `created_at`, `updated_at`, `deleted_at`

Indexes: `(group_uuid)` · unique `(group_uuid, permission_uuid)` · `(group_uuid, permission_uuid)` · `(permission_uuid)`

#### role_groups

Bundles given to a role.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `role_uuid` | uuid | yes | → [roles](#roles), deleted with it | The role |
| `group_uuid` | uuid | yes | → [permission_groups](#permission_groups), deleted with it | The permission group |

Standard columns: `created_at`, `updated_at`, `deleted_at`

Indexes: `(group_uuid)` · `(role_uuid)` · unique `(role_uuid, group_uuid)` · `(role_uuid, group_uuid)`

#### roles_hierarchy

Which role stands above which.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `parent_role_uuid` | uuid | yes | → [roles](#roles), deleted with it | Higher role |
| `child_role_uuid` | uuid | yes | → [roles](#roles), deleted with it | Lower role |

Standard columns: `created_at`, `updated_at`, `deleted_at`

Indexes: `(child_role_uuid)` · `(parent_role_uuid)` · unique `(parent_role_uuid, child_role_uuid)` · `(parent_role_uuid, child_role_uuid)`

## Settings

The most specific value wins: **user → branch → business → default**.

```mermaid
erDiagram
  settings_category {
    uuid uuid PK
    varchar name UK
  }
  settings_category ||--o{ settings : "category_uuid"
  users ||--o{ settings : "created_by"
  users |o--o{ settings : "updated_by"
  settings {
    uuid uuid PK
    uuid category_uuid FK
    varchar key
    varchar data_type
    uuid created_by FK
    uuid updated_by FK
  }
  settings ||--o{ business_setting : "setting_id"
  business ||--o{ business_setting : "business_id"
  users |o--o{ business_setting : "updated_by"
  business_setting {
    uuid uuid PK
    uuid setting_id FK
    uuid business_id FK
    text value
    uuid updated_by FK
  }
  settings ||--o{ branch_setting : "setting_uuid"
  business ||--o{ branch_setting : "business_uuid"
  branches ||--o{ branch_setting : "branch_uuid"
  users |o--o{ branch_setting : "updated_by"
  branch_setting {
    uuid uuid PK
    uuid setting_uuid FK
    uuid business_uuid FK
    uuid branch_uuid FK
    text value
    uuid updated_by FK
  }
  settings ||--o{ user_setting : "setting_id"
  business |o--o{ user_setting : "business_id"
  branches |o--o{ user_setting : "branch_id"
  users |o--o{ user_setting : "user_id"
  user_setting {
    uuid uuid PK
    uuid setting_id FK
    uuid business_id FK
    uuid branch_id FK
    uuid user_id FK
    text value
  }
  settings ||--o{ setting_audit_log : "setting_id"
  users ||--o{ setting_audit_log : "changed_by"
  users |o--o{ setting_audit_log : "updated_by"
  users |o--o{ setting_audit_log : "deleted_by"
  setting_audit_log {
    uuid uuid PK
    varchar setting_audit_log_code
    uuid setting_id FK
    uuid changed_by FK
    uuid updated_by FK
    uuid deleted_by FK
  }
```

#### settings_category

Groups of settings, such as Sales or AI Assistant.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `name` | varchar(100) | yes | unique | Name |
| `description` | text |  |  | Free text |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(created_by)` · unique `(name)` · `(name)`

#### settings

Every setting that exists, with its default.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `category_uuid` | uuid | yes | → [settings_category](#settings_category), blocks deleting | The group |
| `key` | varchar(100) | yes |  | Technical name |
| `label` | varchar(100) |  |  | Name on the screen |
| `data_type` | varchar(20) | yes |  | Kind of value |
| `default_value` | text |  |  | Used when nobody changed it |
| `validation_rules` | json |  |  | Allowed values |
| `is_user_level` | boolean | yes |  | A user may change it |
| `is_business_level` | boolean | yes |  | A business may change it |
| `is_branch_level` | boolean | yes |  | A branch may change it |
| `is_secret` | boolean | yes |  | Hidden value |
| `is_system` | boolean | yes |  | Platform staff only |

Standard columns: `created_by`, `updated_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(category_uuid)` · unique `(category_uuid, key)` · `(category_uuid, key)` · `(is_system)` · `(is_user_level, is_business_level, is_branch_level)`

#### business_setting

Value chosen by a business.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `setting_id` | uuid | yes | → [settings](#settings), deleted with it | The setting |
| `business_id` | uuid | yes | → [business](#business), deleted with it | Business it belongs to |
| `value` | text |  |  | The value, stored as text |
| `version` | integer | yes |  | Goes up with every change |

Standard columns: `updated_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: unique `(business_id, setting_id)` · `(business_id, setting_id)` · `(updated_by)`

#### branch_setting

Value chosen for a branch.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `setting_uuid` | uuid | yes | → [settings](#settings), deleted with it | The setting |
| `business_uuid` | uuid | yes | → [business](#business), deleted with it | Business it belongs to |
| `branch_uuid` | uuid | yes | → [branches](#branches), deleted with it | Branch it belongs to |
| `value` | text |  |  | The value, stored as text |
| `version` | integer | yes |  | Goes up with every change |

Standard columns: `updated_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: unique `(branch_uuid, setting_uuid)` · `(branch_uuid, setting_uuid)` · `(business_uuid)` · `(updated_by)`

#### user_setting

Value chosen by a user.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `setting_id` | uuid | yes | → [settings](#settings), deleted with it | The setting |
| `business_id` | uuid |  | → [business](#business), deleted with it | Business it belongs to |
| `branch_id` | uuid |  | → [branches](#branches), deleted with it | Branch it belongs to |
| `user_id` | uuid |  | → [users](#users), deleted with it | The user |
| `value` | text |  |  | The value, stored as text |

Standard columns: `created_at`, `updated_at`, `deleted_at`

Indexes: `(branch_id)` · `(business_id)` · `(setting_id)` · `(user_id, business_id, branch_id, setting_id)` · `(user_id, setting_id)`

#### setting_audit_log

Every change of a setting. Nothing is overwritten.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `setting_audit_log_code` | varchar(50) |  |  | Readable number |
| `id` | uuid | yes |  | Second id, not a key |
| `setting_id` | uuid | yes | → [settings](#settings), deleted with it | The setting |
| `scope` | varchar(20) | yes |  | Level: user, branch or business |
| `scope_id` | uuid | yes |  | That user, branch or business |
| `old_value` | text |  |  | Before |
| `new_value` | text |  |  | After |
| `changed_by` | uuid | yes | → [users](#users), blocks deleting | Who |
| `changed_at` | timestamptz | yes |  | When |

Standard columns: `updated_at`, `updated_by`, `deleted_at`, `deleted_by`

Indexes: `(changed_at)` · `(changed_by, changed_at)` · `(scope, scope_id, changed_at)` · `(setting_id, changed_at)` · `(setting_id, scope, scope_id)`

## Subscription and payments

What a business pays for using Peek ERP. This is not the money of its shops.

```mermaid
erDiagram
  subscription_plan {
    uuid uuid PK
    varchar name
    enum plan_type
  }
  business ||--o{ subscription : "business_id"
  subscription_plan ||--o{ subscription : "subscription_plan_uuid"
  users ||--o{ subscription : "created_by"
  users |o--o{ subscription : "deleted_by"
  subscription {
    uuid uuid PK
    uuid business_id FK
    uuid subscription_plan_uuid FK
    enum status
    char currency_code
    uuid created_by FK
    uuid deleted_by FK
  }
  business ||--o{ payment : "business_id"
  subscription ||--o{ payment : "subscription_uuid"
  users ||--o{ payment : "created_by"
  users |o--o{ payment : "updated_by"
  users |o--o{ payment : "reviewed_by"
  payment {
    uuid uuid PK
    uuid business_id FK
    uuid subscription_uuid FK
    numeric amount
    uuid created_by FK
    uuid updated_by FK
    uuid reviewed_by FK
  }
  business ||--o{ card : "business_id"
  users ||--o{ card : "created_by"
  users |o--o{ card : "updated_by"
  users |o--o{ card : "deleted_by"
  card {
    uuid uuid PK
    uuid business_id FK
    varchar billing_postal_code
    uuid created_by FK
    uuid updated_by FK
    uuid deleted_by FK
  }
```

#### subscription_plan

Plans that can be bought.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `name` | varchar(100) | yes |  | Name |
| `description` | text |  |  | Free text |
| `plan_type` | enum | yes |  | Kind of plan: `free`, `trial`, `paid`, `enterprise` |
| `billing_cycle` | enum | yes |  | How often it is paid: `monthly`, `yearly`, `custom` |
| `price` | numeric(10,2) |  |  | Price per cycle |
| `trial_days` | integer | yes |  | Free days |
| `grace_period_days` | integer | yes |  | Days the system still works after the end |
| `max_users` | integer |  |  | Limit, empty for none |
| `max_branches` | integer |  |  | Limit, empty for none |
| `max_storage_mb` | bigint |  |  | Limit |
| `feature_config` | json |  |  | Modules, reports, support and AI tokens that are included |
| `is_active` | boolean | yes |  | Off = kept, but not usable |
| `is_public` | boolean | yes |  | Offered to businesses |
| `version` | integer | yes |  | Goes up with every change |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(is_active)` · `(is_active, is_public, plan_type)` · `(is_active, plan_type)` · `(is_public)` · unique `(name, billing_cycle, version) WHERE (deleted_at IS NULL)` · `(plan_type)`

#### subscription

The plan of a business.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `business_id` | uuid | yes | → [business](#business), deleted with it | Business it belongs to |
| `subscription_plan_uuid` | uuid | yes | → [subscription_plan](#subscription_plan), blocks deleting | The plan |
| `status` | enum | yes |  | Present state: `trialing`, `active`, `past_due`, `cancelled`, `expired`, `suspended` |
| `start_date` | date | yes |  | First day |
| `end_date` | date |  |  | Last paid day, empty for no end |
| `next_billing_date` | date |  |  | Next payment |
| `cancelled_at` | timestamptz |  |  | When it was cancelled |
| `cancellation_reason` | text |  |  | Why |
| `auto_renew` | boolean | yes |  | Continues by itself |
| `trial_ends_at` | timestamptz |  |  | End of the trial |
| `grace_period_ends_at` | timestamptz |  |  | End of the extra days |
| `price_at_subscription` | numeric(10,2) | yes |  | Price agreed then |
| `currency_code` | char(3) | yes |  | Currency |
| `discount_percentage` | numeric(5,2) | yes |  | Discount |
| `tax_percentage` | numeric(5,2) | yes |  | Tax |
| `metadata` | json |  |  | Limits agreed with the business and reminders already sent |

Standard columns: `created_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(business_id, status)` · `(business_id, subscription_plan_uuid, status)` · `(end_date)` · `(next_billing_date)` · `(status)` · `(status, auto_renew)`

#### payment

Payments for a subscription. Bank transfers need a check by platform staff.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `business_id` | uuid | yes | → [business](#business), deleted with it | Business it belongs to |
| `subscription_uuid` | uuid | yes | → [subscription](#subscription), deleted with it | The subscription |
| `amount` | numeric(10,2) | yes |  | Amount of money |
| `payment_method` | enum | yes |  | Way of paying: `card`, `bank_transfer`, `wallet`, `manual` |
| `payment_provider` | varchar(50) | yes |  | Payment service |
| `provider_transaction_id` | varchar(100) |  | unique | Number at that service |
| `payment_status` | enum | yes |  | State of the payment: `pending`, `succeeded`, `failed`, `refunded`, `cancelled`, `others` |
| `payment_date` | timestamptz | yes |  | When |
| `failure_reason` | text |  |  | Why it failed |
| `refund_amount` | numeric(10,2) | yes |  | Paid back |
| `refunded_at` | timestamptz |  |  | When it was paid back |
| `invoice_number` | varchar(50) |  |  | Invoice |
| `metadata` | json |  |  | Extra details |
| `bank_reference` | varchar(120) |  |  | Reference of the transfer |
| `payer_name` | varchar(150) |  |  | Who paid |
| `receipt_url` | varchar(600) |  |  | Uploaded receipt |
| `review_status` | enum | yes |  | State of the check: `not_required`, `pending_review`, `approved`, `rejected` |
| `reviewed_by` | uuid |  | → [users](#users), emptied when it is deleted | Checked by |
| `reviewed_at` | timestamptz |  |  | Checked on |
| `review_note` | text |  |  | Note of the check |

Standard columns: `created_by`, `updated_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(business_id, payment_method, review_status)` · `(business_id, payment_status)` · `(payment_date)` · `(payment_date, amount)` · `(payment_status)` · `(provider_transaction_id)` · unique `(provider_transaction_id)` · `(review_status, payment_date)` · `(subscription_uuid, payment_status, payment_date)`

#### card

Saved cards. Only the last four digits and a token of the payment service.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `business_id` | uuid | yes | → [business](#business), deleted with it | Business it belongs to |
| `card_holder_name` | varchar(100) | yes |  | Name on the card |
| `last_four_digits` | char(4) | yes |  | Last four digits |
| `brand` | enum | yes |  | Card brand: `visa`, `mastercard`, `amex`, `other` |
| `expiry_month` | integer | yes |  | Expiry |
| `expiry_year` | integer | yes |  | Expiry |
| `provider_token` | varchar(255) | yes |  | Stands for the card at the payment service |
| `payment_provider` | enum | yes |  | Payment service: `stripe`, `paypal`, `internal`, `other` |
| `is_default` | boolean | yes |  | Used first |
| `is_active` | boolean | yes |  | Off = kept, but not usable |
| `billing_address_line1` | varchar(255) |  |  | Billing address |
| `billing_address_line2` | varchar(255) |  |  | Billing address |
| `billing_city` | varchar(100) |  |  | Billing address |
| `billing_state` | varchar(100) |  |  | Billing address |
| `billing_postal_code` | varchar(20) |  |  | Billing address |
| `billing_country` | char(2) |  |  | Billing address |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(brand)` · `(business_id)` · `(business_id, is_active)` · `(business_id, is_default)` · `(expiry_year, expiry_month)` · `(payment_provider)`

## Public website

```mermaid
erDiagram
  contact_requests {
    uuid uuid PK
    varchar request_type
    varchar name
    varchar business_type
    varchar status
  }
```

#### contact_requests

People who asked for a demo or for the application on the public page. Only platform staff see them.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `request_type` | varchar(20) | yes |  | `demo` or `application` |
| `name` | varchar(100) | yes |  | Name |
| `business_name` | varchar(150) | yes |  | Their business |
| `email` | varchar(150) | yes |  | Email address |
| `phone` | varchar(25) | yes |  | Phone number |
| `business_type` | varchar(60) |  |  | Kind of business |
| `branch_count` | integer |  |  | Number of branches |
| `message` | varchar(1000) |  |  | What they wrote |
| `status` | varchar(20) | yes |  | `new`, `contacted` or `closed` |
| `note` | varchar(500) |  |  | Note of our staff |
| `handled_by` | uuid |  |  | Who changed it last |
| `handled_at` | timestamptz |  |  | When |

Standard columns: `created_at`, `updated_at`

Indexes: `(status, created_at)`

## Technical

```mermaid
erDiagram
  SequelizeMeta {
    varchar name PK
  }
```

#### SequelizeMeta

Which migrations have run. Managed by the migration tool.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `name` | varchar(255) | yes | **PK** | File name of the migration |
