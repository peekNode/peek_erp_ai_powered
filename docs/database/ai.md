<!-- Written by generate.js. Change describe.js instead of this file. -->
# AI tables

Tables of Peek Intelligence: the `ai` schema inside the business database. Every query runs as the role `peek_ai_app`, and **row-level security** only lets it see rows of the business in the login. Conversations can only be read by the person who had them.

Database `peek_erp_core_business`, schema `ai`, 13 tables. [Back to the overview](README.md)

- **→** link enforced by the database (solid line) · **⇢** link kept correct by the app only (dashed line)
- Diagrams show keys and main columns; the tables below them show everything.

| Area | Tables |
|---|---|
| [Conversations](#conversations) | [conversations](#conversations), [messages](#messages), [feedback](#feedback), [tool_executions](#tool_executions) |
| [Drafts and findings](#drafts-and-findings) | [actions](#actions), [recommendations](#recommendations), [explanations](#explanations) |
| [Suggestions at the till](#suggestions-at-the-till) | [product_pairs](#product_pairs), [pair_runs](#pair_runs), [suggestion_results](#suggestion_results) |
| [Service, usage and log](#service-usage-and-log) | [provider_settings](#provider_settings), [usage_logs](#usage_logs), [audit_logs](#audit_logs) |

## Conversations

Deleted after 180 days without use (`AI_RETENTION_DAYS`).

```mermaid
erDiagram
  conversations {
    uuid id PK
    varchar context_type
    varchar status
  }
  conversations ||--o{ messages : "conversation_id"
  messages {
    uuid id PK
    uuid conversation_id FK
  }
  messages ||--o{ feedback : "message_id"
  feedback {
    uuid id PK
    uuid message_id FK
  }
  conversations |o--o{ tool_executions : "conversation_id"
  tool_executions {
    uuid id PK
    uuid conversation_id FK
    varchar status
  }
```

#### conversations

A chat of one user.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `id` | uuid | yes | **PK** | Unique id |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `user_id` | uuid | yes | ⇢ [users](core-system.md#users) | The user |
| `title` | varchar(120) | yes |  | First question |
| `context_type` | varchar(10) | yes |  | About the business or one branch: `business`, `branch` |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Selected branch |
| `status` | varchar(10) | yes |  | Present state: `active`, `archived` |

Standard columns: `created_at`, `updated_at`

Indexes: `(business_id, user_id, updated_at DESC)`

#### messages

Questions and answers.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `id` | uuid | yes | **PK** | Unique id |
| `conversation_id` | uuid | yes | → [conversations](#conversations), deleted with it | The conversation |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `role` | varchar(10) | yes |  | Who wrote it: `user`, `assistant` |
| `content` | text | yes |  | The text |
| `metadata` | jsonb | yes |  | Tables and charts of the answer |
| `token_usage` | jsonb |  |  | Tokens of the answer |

Standard columns: `created_at`

Indexes: `(conversation_id, created_at)`

#### feedback

Thumbs up or down for an answer, one per person.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `id` | uuid | yes | **PK** | Unique id |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `user_id` | uuid | yes | ⇢ [users](core-system.md#users) | The user |
| `message_id` | uuid | yes | → [messages](#messages), deleted with it | The answer |
| `rating` | varchar(10) | yes |  | `up` or `down`: `up`, `down` |
| `comment` | varchar(500) |  |  | Note |

Standard columns: `created_at`

Indexes: unique `(message_id, user_id)`

#### tool_executions

Which figures were looked up. Secrets and personal data are removed.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `id` | uuid | yes | **PK** | Unique id |
| `conversation_id` | uuid |  | → [conversations](#conversations), deleted with it | The conversation |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `user_id` | uuid | yes | ⇢ [users](core-system.md#users) | The user |
| `tool_name` | varchar(60) | yes |  | The lookup |
| `arguments` | jsonb | yes |  | What was asked for |
| `result_summary` | jsonb |  |  | Number of rows and the like |
| `status` | varchar(10) | yes |  | Result: `success`, `denied`, `invalid`, `failed` |
| `execution_time_ms` | integer |  |  | Duration |

Standard columns: `created_at`

Indexes: `(business_id, created_at DESC)`

## Drafts and findings

The AI only writes drafts. A person with the permission approves them.

```mermaid
erDiagram
  conversations |o--o{ actions : "conversation_id"
  actions {
    uuid id PK
    uuid conversation_id FK
    varchar type
    numeric amount
    varchar status
  }
  recommendations {
    uuid id PK
    varchar status
  }
  explanations {
    uuid business_id PK
    varchar cache_key PK
  }
```

#### actions

Orders, transfers and write-offs waiting for approval, and what was decided. Never deleted.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `id` | uuid | yes | **PK** | Unique id |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `conversation_id` | uuid |  | → [conversations](#conversations), emptied when it is deleted | The conversation |
| `requested_by` | uuid | yes | ⇢ [users](core-system.md#users) | Who asked for it |
| `type` | varchar(30) | yes |  | `purchase_order`, `stock_transfer` or `expired_write_off` |
| `branch_ids` | uuid[] | yes | ⇢ [branches](core-system.md#branches) | Branches involved |
| `payload` | jsonb | yes |  | The draft |
| `approved_lines` | jsonb |  |  | What was approved after corrections |
| `amount` | numeric(15,2) | yes |  | Value |
| `fingerprint` | varchar(64) | yes |  | Recognises the same draft |
| `subject` | varchar(160) | yes |  | A newer draft with the same subject replaces this one |
| `status` | varchar(10) | yes |  | Present state: `pending`, `running`, `done`, `failed`, `rejected`, `cancelled`, `replaced` |
| `decided_by` | uuid |  | ⇢ [users](core-system.md#users) | Who decided |
| `decided_at` | timestamptz |  |  | When |
| `note` | varchar(300) |  |  | Note |
| `result` | jsonb |  |  | Record that was created, or the error |
| `expires_at` | timestamptz | yes |  | Valid until |

Standard columns: `created_at`

Indexes: `(business_id, status, created_at DESC)`

#### recommendations

Findings on the Insights tab, from fixed rules.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `id` | uuid | yes | **PK** | Unique id |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `signal_key` | varchar(200) | yes |  | Same finding = same key, so it is stored once |
| `category` | varchar(20) | yes |  | Area |
| `kind` | varchar(40) | yes |  | The rule |
| `priority` | varchar(10) | yes |  | How important: `high`, `medium`, `low` |
| `evidence` | jsonb | yes |  | The figures behind it |
| `status` | varchar(10) | yes |  | Present state: `open`, `done`, `dismissed` |
| `updated_by` | uuid |  | ⇢ [users](core-system.md#users) | Who closed it |
| `expires_at` | timestamptz |  |  | Valid until |

Standard columns: `created_at`, `updated_at`

Indexes: unique `(business_id, signal_key)`

#### explanations

Finished explanations of screens, shared for the day.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `business_id` | uuid | yes | **PK**<br>⇢ [business](core-system.md#business) | Business it belongs to |
| `cache_key` | varchar(64) | yes | **PK** | Stands for screen, branches, dates, language and day |
| `text` | text | yes |  | The explanation |

Standard columns: `created_at`

## Suggestions at the till

Worked out once a day from 90 days of bills. No AI model is involved.

```mermaid
erDiagram
  public_products |o..o{ product_pairs : "product_id"
  public_products |o..o{ product_pairs : "with_product_id"
  product_pairs {
    uuid business_id PK
    uuid product_id PK
    uuid with_product_id PK
  }
  pair_runs {
    uuid business_id PK
  }
  public_sales |o..o{ suggestion_results : "sale_id"
  public_products |o..o{ suggestion_results : "product_id"
  suggestion_results {
    uuid business_id PK
    uuid sale_id PK
    uuid product_id PK
    numeric amount
  }
```

#### product_pairs

Products that are bought together more often than by chance.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `business_id` | uuid | yes | **PK**<br>⇢ [business](core-system.md#business) | Business it belongs to |
| `product_id` | uuid | yes | **PK**<br>⇢ [products](core-business.md#products) | On the bill |
| `with_product_id` | uuid | yes | **PK**<br>⇢ [products](core-business.md#products) | Suggested with it |
| `bills` | integer | yes |  | Bills with both |
| `share` | real | yes |  | Part of the buyers who took both (0.3 = 30 of 100) |
| `lift` | real | yes |  | Times more than by chance |

#### pair_runs

When the pairs of a business were last worked out.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `business_id` | uuid | yes | **PK**<br>⇢ [business](core-system.md#business) | Business it belongs to |

Standard columns: `updated_at`

#### suggestion_results

What became of a suggestion.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `business_id` | uuid | yes | **PK**<br>⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid | yes | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `sale_id` | uuid | yes | **PK**<br>⇢ [sales](core-business.md#sales) | The bill |
| `product_id` | uuid | yes | **PK**<br>⇢ [products](core-business.md#products) | The product |
| `added` | boolean | yes |  | Added or removed by the cashier |
| `amount` | numeric(15,2) | yes |  | Value on the bill |

Standard columns: `created_at`

Indexes: `(business_id, created_at DESC)`

## Service, usage and log

```mermaid
erDiagram
  provider_settings {
    uuid business_id PK
    varchar provider
  }
  conversations |o..o{ usage_logs : "conversation_id"
  usage_logs {
    uuid id PK
    uuid conversation_id
    varchar provider
    varchar feature
    varchar status
  }
  audit_logs {
    uuid id PK
  }
```

#### provider_settings

The AI service a business chose.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `business_id` | uuid | yes | **PK**<br>⇢ [business](core-system.md#business) | Business it belongs to |
| `provider` | varchar(20) | yes |  | The service |
| `model` | varchar(100) |  |  | Own choice of model |
| `secret` | text |  |  | API key, encrypted |
| `key_hint` | varchar(4) |  |  | Last characters of the key |

Standard columns: `updated_by`, `updated_at`

#### usage_logs

Tokens and cost of every AI request.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `id` | uuid | yes | **PK** | Unique id |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `user_id` | uuid | yes | ⇢ [users](core-system.md#users) | The user |
| `conversation_id` | uuid |  | ⇢ [conversations](#conversations) | The conversation |
| `provider` | varchar(20) |  |  | The service |
| `model` | varchar(60) |  |  | The model |
| `feature` | varchar(30) | yes |  | `chat` or `explain` |
| `status` | varchar(20) | yes |  | Result |
| `input_tokens` | integer | yes |  | Tokens sent |
| `cached_input_tokens` | integer | yes |  | Part of them at the lower price |
| `output_tokens` | integer | yes |  | Tokens received |
| `estimated_cost` | numeric(12,6) |  |  | Cost in US dollars |
| `response_time_ms` | integer |  |  | Duration |

Standard columns: `created_at`

Indexes: `(business_id, created_at DESC)`

#### audit_logs

Refused requests, approvals, deletions and other important steps. Can only be added to.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `id` | uuid | yes | **PK** | Unique id |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `user_id` | uuid | yes | ⇢ [users](core-system.md#users) | The user |
| `action` | varchar(40) | yes |  | What happened |
| `detail` | jsonb | yes |  | Details |

Standard columns: `created_at`

Indexes: `(business_id, created_at DESC)`
