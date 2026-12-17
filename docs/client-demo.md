# Client demo: PeekMart

[Back to the README](../README.md)

```bash
cp .env.example .env                                                    # first time only
docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d --build
node docker/seed/demo-data.js                                           # ~4 min, builds one year of data
```

Open http://localhost:3000 and sign in (all passwords `Demo@12345`):

| Login | Role | Sees |
|---|---|---|
| **`owner@peekmart.demo`** | Owner | the whole business: POS, stock, finance, analytics, staff & custom roles — **use this for the business demo** |
| `colombo.manager@peekmart.demo` (also `kandy.`/`jaffna.`) | Branch Manager | everything for their own branch only |
| `cashier1@peekmart.demo` (Colombo), `cashier2` (Kandy), `cashier3` (Jaffna) | Cashier (custom role) | POS, customers, stock lookup for their branch |
| `stock@peekmart.demo` | Stock Keeper (custom role) | products, inventory, purchases, suppliers in Colombo |
| `accounts@peekmart.demo` | Accountant (custom role) | finance, reports, analytics and read-only business records in Colombo |
| `demo@peekerp.local` | Super Admin | the platform: businesses, users, roles & permissions, settings, subscriptions — no business operations |
| `admin@peekmart.demo` | Admin | platform helper (same as super admin, cannot manage the super admin) |

**Just before a demo**, run `node docker/seed/demo-data.js` again. It only adds the days since the last
sale up to the current time, so "today" is never empty. Sales exist only for shop hours (8:00–20:30 Sri Lanka time).

Worth showing: make a sale as a cashier with the Customer Display open (it opens from the till; allow pop-ups),
approve the pending stock adjustment and supplier returns as the owner, and review GreenLeaf's pending
bank transfer as the super admin (Subscriptions → Bank transfers).

## Role model

- **System** — bootstrap account; only exists to create the super admin.
- **Super Admin / Admin** — run the platform. They never see or run sales, stock, finance or analytics.
- **Owner** — full control of their business and all branches; grants/revokes staff permissions
  (only permissions they hold, never platform ones) and creates custom roles for the business.
- **Branch Manager** — full control of their own branch; manages staff and custom roles there; cannot touch the owner.
- **Custom roles** (e.g. *Cashier*) — belong to one business and can do exactly what they're granted.

Built-in role permissions live in `peek_erp_system_backend/apps/core-system/src/modules/rbac/constants/role-matrix.js`.
The API gateway checks every business request: the user must belong to that business, a
branch-limited user must stay in their branch, and the endpoint's permission must be held.

Demo mode runs a **production build** of the frontend, so every page is precompiled and loads instantly.
(The plain dev mode compiles each page on first visit, which takes 15–30 s on this machine.)

The seeder creates, all fictional, through the real API:

- **PeekMart Supermarket** with 3 branches (Colombo, Kandy, Jaffna), an active "Enterprise" subscription
- staff with roles: owner, admin, 3 branch managers, and a custom **Cashier** role (created by the owner)
  for 3 cashiers — all `Demo@12345`
- two more tenants for the platform screens: GreenLeaf Organics (bank transfer awaiting approval) and CityTech Electronics
- 51 products in 8 departments, 10 suppliers with contracts, about 200 customers, 3 bank accounts, hire-purchase plans
- **365 days of trading** up to now: about 9,800 sales (cash, card, credit, cheque, installments, loyalty points), returns,
  1,300 purchase orders, supplier returns, stock adjustments/transfers/expiry disposals, credit settlement, cheques
  (cleared, bounced, pending), installment collection and defaults, monthly expenses
- all 43 settings, customer-display branding and promotions, a year of subscription payments, notifications

Everything goes through the real API, so stock, ledgers and permissions follow the system's own logic; the timestamps
are then moved to the simulated day directly in Postgres. The script lists any refused request under "API problems".

| File in `docker/seed/` | What it does |
|---|---|
| `demo-data.js` | entry point: business, branches, staff, subscription |
| `demo-data-business.js` | catalogue and the day-by-day trading history |
| `demo-data-platform.js` | roles, settings, customer displays, billing, other tenants, notifications |
| `demo-data-db.js` | Postgres connection and back-dating |

Re-seed business data from scratch: `sh docker/seed/reset-business-db.sh && node docker/seed/demo-data.js`
(`DAYS=60 node docker/seed/demo-data.js` for a shorter history).
