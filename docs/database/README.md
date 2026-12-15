# Peek ERP database documentation

Peek ERP keeps its data in PostgreSQL 16, in three databases. Each belongs to one backend service; a service never reads
the database of another one directly.

| Document | Database | Tables | What is in it |
|---|---|---|---|
| [Core system](core-system.md) | `peek_erp_core_system` | 26 | businesses, branches, users, roles, settings, subscriptions |
| [Business](core-business.md) | `peek_erp_core_business`, schema `public` | 33 | products, stock, sales, purchases, customers, money |
| [AI](ai.md) | `peek_erp_core_business`, schema `ai` | 13 | conversations, drafts, usage, suggestions at the till |
| [Notification](notification.md) | `peek_erp_notification` | 5 | events, templates, push, email, SMS |

Each document has a diagram per area and a table with the type, link and meaning of every column.

## The big picture

```mermaid
flowchart LR
  web["Web app"] --> gw["API gateway<br/>checks login, permission and branch"]
  gw --> cs["core-system"] --> dbs[("peek_erp_core_system")]
  gw --> cb["core-business"] --> dbb[("peek_erp_core_business<br/>schemas public and ai")]
  gw --> n["notification"] --> dbn[("peek_erp_notification")]
  cb -. "business, branch and user ids" .-> dbs
  n -. "user ids" .-> dbs
```

Dotted lines are ids that point into another database. PostgreSQL cannot check those, so the services have to. Never delete
a business, branch or user row by hand: its sales and stock would stay behind without an owner.

## The main tables

```mermaid
erDiagram
  business ||--o{ branches : has
  business ||--o{ users : has
  users ||--o{ user_roles : has
  roles ||--o{ user_roles : "given by"
  business ||..o{ products : sells
  branches ||..o{ current_stocks : stores
  products ||--o{ current_stocks : "batches of"
  suppliers ||--o{ purchases : delivers
  purchases ||--|{ purchase_items : contains
  products ||--o{ purchase_items : "ordered as"
  branches ||..o{ sales : makes
  customers |o--o{ sales : buys
  sales ||--o{ sales_items : contains
  current_stocks ||--o{ sales_items : "sold from"
  sales ||--o{ sales_returns : "returned as"
  sales ||--o{ installment_contracts : "paid by"
  products ||--o{ stock_movements : "moved as"
  banks ||--o{ bank_transactions : records
  credits ||--o{ credit_payments : "paid by"
```

Solid line = enforced by the database. Dashed line = kept correct by the app only.

## What happens to the data

| When | Written to |
|---|---|
| An order is received | `purchases` becomes `received` → new batches in `current_stocks` → `stock_movements` (in). If it is completed with its payment, also the money in `bank_transactions`, `cash_transactions`, `cheques` or `credits` |
| A bill is made | `sales` and `sales_items` → less in `current_stocks` → `stock_movements` (out) → money, as above → `loyalty_points` → `installment_contracts` if paid in installments |
| Goods come back | `sales_returns` and `sales_return_items` → `stock_movements` (in) → refund. The bill keeps its figures, only its status changes |
| Stock is corrected or moved | `stock_adjustments` as `pending` → after approval `current_stocks` and `stock_movements` |
| The AI prepares an order | `ai.actions` as `pending` → after approval the same tables as above |

## Rules used everywhere

- **Ids** are UUIDs. Numbers for people, such as `SAL-0001`, are in a separate `..._no` or `..._code` column.
- **Ownership:** main tables have `business_id`, most also `branch_id`. Every query must filter by them. Line tables, such as
  `sales_items`, `purchase_items` and `credit_payments`, do not have it: join them to their main table and filter there.
- **Deleting:** rows with `deleted_at` are deleted for the user but stay in the table. Leave them out with
  `deleted_at IS NULL`.
- **Standard columns:** `created_at`, `updated_at`, `deleted_at` (when) and `created_by`, `updated_by`, `deleted_by` (which
  user). The documents only name them.
- **Money** is `numeric(15,2)` (`numeric(18,2)` in `daily_analytics`) in the currency of the business. **Times** are stored in UTC; the shops are in `Asia/Colombo`.
- **Names are not uniform:** the same link can be called `business_id` or `business_uuid`, `sales_id` or `sales_uuid`.

Useful for reports:

```sql
-- Sales of a day, as the app counts them
SELECT SUM(total_amount) FROM sales
 WHERE business_id = '...' AND status = 'completed' AND deleted_at IS NULL
   AND (sold_at AT TIME ZONE 'Asia/Colombo')::date = '2026-12-14';

-- Stock of a product per branch
SELECT branch_id, SUM(available_quantity) FROM current_stocks WHERE product_uuid = '...' GROUP BY branch_id;
```

## How tables are created

| Database | By | Good to know |
|---|---|---|
| Core system | migrations in `apps/core-system/src/database/migrations`, at every start | the safe way: each change is a file |
| Business, notification | Sequelize `sync({ alter: true })` from the models, at every start | changes tables without a record of it, see below |
| AI | `apps/core-business/src/modules/intelligence/db/schema.sql`, at every start | can be run again at any time |

## Known problems

Found while writing this documentation, on 15 December 2026. None is fixed yet.

1. **A second business cannot use the same numbers.** Numbers are counted per business, so every business starts with
   `SAL-0001`, but the database wants them to be unique over all businesses. The first sale of a second business is refused
   (`duplicate key … sales_sales_no_key`). Ten tables number this way: bills, purchases, customers,
   suppliers, banks, bank transactions, credits, sales returns, stock adjustments and installment contracts. Only the bill
   was tried; the others have the same rule. Purchase return numbers are typed in, so they only clash when two businesses
   use the same one.
   The unique rule should cover `business_id` and the number together.
2. **Identical indexes pile up.** The unique indexes exist about 48 times each. The likely cause is
   `sync({ alter: true })`, which seems to add them again when the service starts. The demo database has
   619 needless copies that take 969 MB of 2,340 MB, and every sale has to update them. Migrations would stop this, and one
   copy of each is enough. The documents list each index once.
3. **Misleading column:** `purchase_items.stock_uuid` contains a product, not a batch.
4. **`two_factor_secret` is stored readable** in `user_security`. It should be encrypted like the AI keys.

## Keeping this up to date

```bash
node docs/database/generate.js
```

This reads the structure (never the data) from the running Docker database and writes the four documents again. It stops
when a new table or column has no description: add it in `describe.js`. Only this page is written by hand.
