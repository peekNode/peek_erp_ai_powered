# Development notes

[Back to the README](../README.md)

## Running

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
