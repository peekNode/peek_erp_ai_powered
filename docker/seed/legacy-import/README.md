# Import a shop from the old PeekERP

Moves the data of the old PeekERP (Django, one PostgreSQL database) into this app: products, stock,
suppliers, customers and loyalty points, bills, purchases, credits and their payments, cheques, the cash
ledger and the bank accounts. Bill, purchase, product and customer numbers stay the same
(`SLS-3508` becomes `SAL-3508`).

The app gets only what the shop needs to run, besides the roles, permissions and settings it makes at the first
start:

- the **super admin**, a **business**, its **branch**, a **subscription** and the **owner**
- no demo data and no other staff (the owner adds them in the app)

## Run

1. Make a backup of the old database: `pg_dump -Fc peek_erp > peek_erp.dump`
2. Start a fresh app with an empty business database (`docker compose down -v`, then `docker compose up -d`
   on a computer; on the server, see *Server* below).
3. In the main folder:

```bash
BUSINESS_NAME="Shop name" SUPER_ADMIN_EMAIL=admin@example.com OWNER_EMAIL=owner@example.com \
  node docker/seed/legacy-import/index.js path/to/peek_erp.dump
```

It takes about a minute. All business rows load in one transaction: when anything fails, nothing is saved.
At the end it runs 8 consistency checks and prints the passwords of the new logins **once**: keep them.

## Settings (environment)

Keep the real values in a file outside the repository (for example `backups/import.env`, then
`set -a; . backups/import.env; set +a`): this repository is public.

| Setting | Default |
|---|---|
| `BUSINESS_NAME` | required; also signs the SMS receipt. `BUSINESS_LEGAL_NAME`: the same |
| `BUSINESS_ADDRESS`, `BUSINESS_CITY`, `BUSINESS_PHONE`, `BUSINESS_EMAIL` | empty |
| `SUPER_ADMIN_EMAIL` | required. `SUPER_ADMIN_USERNAME`, `_FIRST_NAME`, `_LAST_NAME`, `_PASSWORD`: `admin`, `Super Admin`, a new password if empty |
| `OWNER_EMAIL` | required. `OWNER_USERNAME`, `_FIRST_NAME`, `_LAST_NAME`, `_PHONE`, `_PASSWORD`: `owner`, `Shop Owner`, none, a new password if empty |
| `SYSTEM_EMAIL`, `SYSTEM_PASSWORD` | the first system account (change its password on a server) |
| `PLAN`, `SUBSCRIPTION_END` | `Enterprise`, one year from today |
| `FINANCIAL_YEAR_START` | `2025-04-01` |

If the super admin or owner already exists (a second run), give its password in the setting.

## What changes on the way

| Old | New |
|---|---|
| Cash ledger below zero (cash purchases were paid from money the old app never recorded) | one *Opening cash balance brought forward* entry before the first day, just enough that cash never goes below zero. The app refuses cash payments when cash would go below zero |
| Stock on hand | kept per batch; an *Opening stock* movement covers what purchases and sales do not explain |
| A credit marked paid without a payment record | one payment for the difference |
| Supplier address | the app has no field for it: written to `<dump>.supplier-addresses.csv` |
| Staff and their passwords | not moved; all records are entered by the owner |
| A barcode scanned several times into one field | the single barcode |

Loans, installments, stock transfers, payroll and cash donations are not handled; the import stops if
the old data has any. It handles one branch.

## Server

The script talks to the app at `API` (default `http://localhost:8000/api/v1`) and to the database through
`docker compose exec postgres`, so run it in the project folder on the server with
`COMPOSE_FILE=docker-compose.prod.yml` and `API=http://127.0.0.1:15800/api/v1`.
