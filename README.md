# Peek ERP – local Docker setup

Peek ERP with the Peek Intelligence AI assistant. Everything is in this repository:

| Folder | What | Started from |
|---|---|---|
| `peek_erp_system_backend/` | API services | `peek_erp_system_backend`, branch `demo/client-demo` |
| `peek_erp_system_frontend/` | web app | `peek_erp_system_frontend`, branch `demo/client-demo` |
| `docker/` | database setup and demo data | |

**Database documentation** with diagrams: [docs/database](docs/database/README.md)

### Getting the code

```bash
git clone git@github.com:peekNode/peek_erp_ai_powered.git
cd peek_erp_ai_powered
cp .env.example .env   # then replace the example secrets before real use
```

Backend and frontend are ordinary folders of this repository, not submodules as in the original project.

## One year of supermarket data (AI version)

```bash
node docker/seed/supermarket/index.js
```

Loads Harvest Lane Supermarket: 3 branches and about 263,000 bills up to today. Logins and the planted
situations to test against are in [docker/seed/supermarket/README.md](docker/seed/supermarket/README.md).
Use either this or the smaller client demo below, not both in one database.

## Peek Intelligence (AI assistant)

Ask questions about the business in English, Tamil or Sinhala: *Peek Intelligence* in the menu, or the round button on
every page. Every figure comes from fixed, tested queries in the app; the AI model only chooses the query and explains the
result. It can prepare orders, stock transfers and write-offs of expired stock, but a person must approve each one.

**Switch on explanations:** the owner chooses an AI service in *Settings → AI Assistant* and pastes a key. It is tested,
then stored encrypted; it is never shown again or sent to the browser. Or set a default for all businesses in `.env`
(see `.env.example`), then `docker compose up -d core-business`.

| Service | Cost | Good to know |
|---|---|---|
| Google Gemini | free plan | Google may use free-plan questions to improve its products |
| Groq | free plan | very fast, small limits per minute and day |
| OpenRouter | free models | 50 requests a day, 1,000 after buying $10 of credit; some free models store or train on questions |
| Ollama | free | runs on your own computer, nothing leaves it; needs about 10 GB of memory for `gemma4` |
| OpenAI, Claude | paid | |

Models, limits and privacy notes are in `.../intelligence/gateway/catalog.json`. A service that fails is never replaced by
another company; the answer then shows the figures without an explanation.

**Ollama:** install it, run `ollama pull gemma4`, set its context length to at least 16,000 tokens (slider in the Ollama app,
or `OLLAMA_CONTEXT_LENGTH=16000 ollama serve`; the small default cuts questions off), put
`OLLAMA_BASE_URL=http://host.docker.internal:11434/v1` in `.env` and run `docker compose up -d core-business`.

Without a service the assistant still answers common questions with figures, tables and charts. The *Insights* tab never
needs one.

| What | Where |
|---|---|
| Prompts, as text files | `peek_erp_system_backend/apps/core-business/src/modules/intelligence/prompts/` |
| What the AI may look up (tools) | `.../intelligence/tools/modules/` |
| Insight rules (no AI) | `.../intelligence/recommendations/signals.js` |
| Tamil and Sinhala wording | `.../intelligence/locales/` |
| Provider adapters and prices | `.../intelligence/gateway/` |
| Tables (`ai` schema, row-level security) | `.../intelligence/db/schema.sql` |
| Actions with approval | `.../intelligence/actions/` (`types.js` lists what is possible) |
| Screens | `peek_erp_system_frontend/components/ai/`, `app/(dashboard)/intelligence/` |

**Settings → AI Assistant:** answer language and length (per business and per user), on/off, and the monthly token limit.
Over the limit, answers keep coming without explanations.

**How tokens are kept low**

1. Common questions are recognised locally, so the figures travel with the question: one model call, not two.
2. The model gets compact tables (at most 12 rows, no ids), while the screen shows everything.
3. The fixed prompt is identical for everyone, so the provider bills repeats at its cached price.
4. Simple lookups use the cheaper model. The same question within 10 minutes uses no tokens.
5. Only the last 6 messages are sent along, shortened.

**On the other pages**

| Page | What | Uses AI |
|---|---|---|
| Analytics | *In simple words* on every tab and *Explain* on the charts: what happened, why it matters, what to do | only after a click |
| Inventory | *What to do today*: order, move, write off, sell before it expires, not selling. Drafts with one click | only to explain the list |
| Make Sale | *Customers also buy*: refills after each product, with *Add* and remove buttons | never |

- An explanation is stored and shared by everyone with the same branches, dates and language until the end of the day
  (about 1,200 tokens each). The server loads the figures itself (`.../intelligence/explain/`). What a chart shows is a
  fixed text in three languages (`guide.json`).
- Suggestions come from the bills of the last 90 days: products bought together more often than by chance, in stock at the
  branch. They are worked out again once a day (`.../intelligence/suggestions/`). *Analytics → Bought Together* shows what
  they bring in. The box is hidden for a loaded draft, because completing a draft does not save added products.

**Actions with approval**

Ask "Prepare orders for Negombo", "create stock transfers" or "write off expired stock", or name products and quantities
(that needs an AI service). The assistant only saves a draft. Nothing changes until someone presses *Approve*, in the answer or
under *Approvals*, where quantities can still be corrected.

| Draft | After approval | Needed to prepare | Needed to approve, besides `BACKEND:AI:ACTION:APPROVE` |
|---|---|---|---|
| Purchase order | order with status *ordered*; receiving and paying stay manual | `RETAIL:PURCHASE:CREATE` | `RETAIL:PURCHASE:CREATE` |
| Stock transfer | stock moves at once | `RETAIL:STOCK_MOVEMENT:CREATE` | `RETAIL:STOCK_MOVEMENT:CREATE` and `UPDATE` |
| Expired stock write-off | stock is removed and recorded as a loss | same | same |

- Owners and branch managers can approve by default; give a custom role the permission to let it approve. The approver needs
  access to every branch involved, so a transfer between branches needs someone who can see both.
- People with the permission may approve their own drafts.
- Quantities follow fixed rules and prices come from the last purchase. The AI model cannot set a price or approve.
- Permission, branch, supplier and stock are checked again at approval. Drafts expire after 72 hours.
- Every step is recorded in `ai.actions` and `ai.audit_logs`, which the cleanup of old conversations does not touch.

**Access:** the business and user come from the login, never from the AI. Each lookup checks the user's permissions and
branches again. Give a custom role the `BACKEND:AI:ASSISTANT:*` permissions to let it use the assistant; it still sees
only what its other permissions allow. Conversations are private to each user and deleted after 180 days without use
(`AI_RETENTION_DAYS`). Customer phone numbers, emails and addresses are never looked up for the model.

Tests: `docker compose exec core-business sh -c "cd /app && npx jest --projects apps/core-business --coverage=false -- intelligence"`

## Client demo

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
bank transfer as the super admin (Subscriptions → Bank Transfers).

### Role model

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

- **PeekMart Supermarket** with 3 branches (Colombo, Kandy, Jaffna), an active "Business" subscription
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

## Development

```bash
docker compose up -d --build   # dev mode: bind-mounted source, hot reload
docker compose logs -f
docker compose down            # add -v to also wipe DB/RabbitMQ data
```

| Service | URL |
|---|---|
| Frontend (Next.js) | http://localhost:3000 |
| API Gateway | http://localhost:8000 |
| core-system / core-business / notification | :3001 / :3002 / :3003 (only reachable through the gateway, so a direct hit returns 403) |
| RabbitMQ UI | http://localhost:15672 (user/pass from `.env`) |
| Postgres | localhost:5433 (5433 because a local Postgres uses 5432) |

- Backend runs under `nodemon -L` (file polling, needed for Windows bind mounts). After changing
  `package.json` or `packages/`, rebuild with `docker compose up -d --build`.
- On start, core-system runs migrations and, on an empty DB, the seeders (`docker/core-system-init.sh`).
  The permission catalogue the seeders need comes from `docker/seed/permissions.csv`
  (the backend reads it from a git-ignored path otherwise). System login: `system@internal.local` / `sYst3m!B00tStr4p2026`.
- Backend tests: `docker compose exec -e NODE_ENV=test core-system sh -c "cd apps/core-system && npx jest"`;
  core-business tests run from the repo root: `... core-business sh -c "cd /app && npx jest apps/core-business"`.

## Known product behaviour

- A hire-purchase sale made live at the till is recorded at the down payment only, so its margin looks low.
  Seeded ones are recorded at full price, with only the down payment banked.
- Partially returned sales are left out of revenue completely (analytics count only `completed` sales).
- Card payments for subscriptions use a mock provider; Stripe checkout needs real keys.

## Fixes compared with the original project

**Backend, one-year demo:** subscription guard locked out a whole business after a non-owner's request; branch managers'
stock and analytics requests without a branch returned every branch (Express 5 ignores writes to `req.query`); profit and
turnover analytics counted each sale once per stock batch; hours shown in UTC; supplier-return approval, credit-note
refunds, bank refunds, cheque clearing and bank-transfer submission all failed; expenses included supplier cheques and
refunds; receipts for bank transfers are now served to super admins only; list endpoints return real totals; new
`GET /analytics/overview`; random notification failures are now opt-in (`SIMULATE_DELIVERY_FAILURES=true`).

**Frontend, one-year demo:** customers, finance, installments, sales and purchase history had no paging beyond the first
rows; summary cards counted only the visible page; dashboards showed about 10 days as "consolidated" revenue and several
hardcoded figures; subscription page showed neither the current plan nor the right currency.

**Backend** (on top of `fea-specific_api`): gateway targets from env; Token/User FK; fresh-DB migration order;
settings `/effective` validation; code sequences after seeding; user-roles API matching the frontend;
RBAC hierarchy checks (fast path left `roleUuids` empty); Subscription/Card/Payment `business_id` FKs;
gateway hang on empty JSON bodies; login rate limit shared by all users; installment endpoints
(`business_id` undefined); installment schedules for back-dated sales.

**Frontend** (on top of `fea-manual_modification`): business currency instead of `$` on dashboards;
product catalogue limited to 10 items.
