# Peek ERP

Peek ERP runs a retail business with several branches: billing, stock, purchases, customers, money and reports. Its AI
assistant, *Peek Intelligence*, answers questions and prepares orders in English, Tamil and Sinhala.

**Contents:** [Architecture](#architecture) · [Microservices](#microservices) · [Databases](#databases) ·
[Technologies](#technologies-and-where-they-are-used) · [Folders](#folders) · [Install](#install) ·
[Configure](#configure) · [Settings](#settings-worth-knowing) · [Demo data](#demo-data-seeding) · [Logins](#default-logins) ·
[Daily use](#daily-use) · [Problems](#if-something-does-not-work) · [More documentation](#more-documentation)

## Architecture

```mermaid
flowchart TB
  user(["Browser"]) --> web["<b>Frontend</b> :3000<br/>Next.js, React"]
  web -- "/api/v1/..." --> gw["<b>api-gateway</b> :8000<br/>login, permission and branch check,<br/>rate limit, subscription check"]

  gw --> sys["<b>core-system</b> :3001<br/>users, roles, branches,<br/>settings, subscriptions"]
  gw --> biz["<b>core-business</b> :3002<br/>sales, stock, purchases, finance,<br/>reports, AI assistant"]
  gw --> note["<b>notification</b> :3003<br/>app messages, email, SMS"]

  sys -. "send a message" .-> note
  biz -. "send a message" .-> note
  biz -. "settings" .-> sys
  note <--> mq[["RabbitMQ<br/>message queues"]]

  sys --> db1[("peek_erp_<br/>core_system")]
  biz --> db2[("peek_erp_<br/>core_business")]
  note --> db3[("peek_erp_<br/>notification")]
  biz -. "only if an AI service is chosen" .-> ai["Gemini, Groq, OpenRouter,<br/>Ollama, OpenAI, Claude"]
```

**What happens when a bill is made**

1. The browser sends the bill to the frontend, which passes every `/api/v1/...` call on to the gateway.
2. The gateway reads the login token and checks the subscription, the business, the branch and the permission.
3. It forwards the request to `core-business` with a shared secret. The services refuse requests that did not come through
   the gateway.
4. `core-business` saves the bill, the stock and the money together: either everything is saved or nothing.
5. It asks `notification` to tell the right people. The message goes through a RabbitMQ queue, so the cashier does not wait.

## Microservices

Each service is its own program with its own database. A service never reads the database of another one; it asks by HTTP.

| Service | Port | Does | Folder |
|---|---|---|---|
| **Frontend** | 3000 | All screens: till, stock, finance, analytics, settings, platform administration | `peek_erp_system_frontend/` |
| **api-gateway** | 8000 | The only entrance. Checks every request and sends it to the right service | `peek_erp_system_backend/apps/api-gateway/` |
| **core-system** | 3001 | Login, users, roles and permissions, businesses, branches, settings, subscriptions, customer display | `.../apps/core-system/` |
| **core-business** | 3002 | Products, stock, sales, purchases, suppliers, customers, installments, finance, analytics, reports, AI | `.../apps/core-business/` |
| **notification** | 3003 | Messages in the app, live updates, email and SMS. Email and SMS are only simulated: no provider is connected yet | `.../apps/notification/` |

Inside a service, a request goes **route → controller → service → repository → database**. Steps that touch several areas,
such as a sale, are in an *orchestrator*.

## Databases

One PostgreSQL server with three databases. They are created and updated automatically when the services start.

| Database | Service | Tables | Content |
|---|---|---|---|
| `peek_erp_core_system` | core-system | 27 | businesses, branches, users, roles, settings, subscriptions |
| `peek_erp_core_business` | core-business | 37 + 13 for AI | products, stock, sales, purchases, customers, money; AI tables in the schema `ai` |
| `peek_erp_notification` | notification | 5 | events, templates, messages |

Bill and document numbers (`SAL-0001`, `PO-0001`) count separately for each business and have no highest number: after
`SAL-9999` comes `SAL-10000`. Internally every record has a UUID.

**Every table and column, with diagrams: [docs/database](docs/database/README.md)**

## Technologies and where they are used

| Area | Technology | Used for |
|---|---|---|
| **Frontend** | Next.js 16, React 19, TypeScript | pages, in `app/` |
| | Tailwind CSS 4, Radix UI | design and basic components, in `components/` |
| | TanStack Query, Axios | loading data, in `hooks/` and `services/` |
| | Zustand | login, chosen business and branch, in `store/` |
| | React Hook Form, Zod | forms and their checks |
| | Recharts | charts |
| | Socket.IO client | live messages |
| **Backend** | Node.js 20, Express 5 | all four services |
| | Sequelize 6 | database access, in `src/models/` |
| | Joi | checks of incoming data in core-business and notification |
| | JSON Web Tokens, bcrypt | login; passwords are stored hashed |
| | Helmet, express-rate-limit | protection of the gateway |
| | Socket.IO | live messages from notification |
| | Puppeteer, ExcelJS | reports as PDF and Excel, in core-business |
| | Swagger | API description at http://localhost:8000/docs |
| **AI** | OpenAI and Anthropic SDKs | connection to the chosen AI service, in `core-business/src/modules/intelligence/` |
| **Data** | PostgreSQL 16 | all data |
| | RabbitMQ 3.13 | queues for messages |
| **Operation** | Docker Compose | starts everything, `docker-compose.yml` |
| **Tests** | Jest | backend tests, next to the code in `tests/` |

## Folders

```text
peek_erp_ai_powered/
├── docker-compose.yml           starts everything
├── docker-compose.demo.yml      faster frontend for presentations
├── .env.example                 example configuration
├── docker/
│   ├── postgres/init/           creates the three databases
│   └── seed/                    demo data
├── docs/                        more documentation
├── peek_erp_system_backend/
│   ├── apps/                    the four services
│   └── packages/                code shared by the services
└── peek_erp_system_frontend/    the web app
```

## Install

**You need**

- [Git](https://git-scm.com) and [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker with Compose)
- 8 GB of memory for Docker. With the demo data the app uses about 4.5 GB.
- [Node.js](https://nodejs.org) 20 or newer, only to load the demo data
- Free ports: 3000, 3001, 3002, 3003, 8000, 5433, 5672, 15672

**1. Clone the project**

```bash
git clone -b development git@github.com:peekNode/peek_erp_ai_powered.git
cd peek_erp_ai_powered
```

Without an SSH key on GitHub: `git clone -b development https://github.com/peekNode/peek_erp_ai_powered.git`

**2. Make the configuration**

```bash
cp .env.example .env
```

For a try on your own computer it works as it is. Before real use, see [Configure](#configure).

**3. Start**

```bash
docker compose up -d --build
```

The first time takes several minutes. The databases, tables, roles and settings are created automatically. The app is ready when
this shows `running on port 8000`:

```bash
docker compose logs -f api-gateway
```

**4. Load the demo data** (recommended, the app is empty otherwise): see [Demo data](#demo-data-seeding)

**5. Open http://localhost:3000.** Visitors see the public page there; *Login* takes you to the [default logins](#default-logins).

## Configure

All settings are in the file `.env` in the main folder. It is never uploaded to GitHub.

| Setting | Meaning | Before real use |
|---|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD` | database login | change the password **before the first start** |
| `POSTGRES_HOST_PORT` | database port on your computer, 5433 | |
| `RABBITMQ_USER`, `RABBITMQ_PASSWORD` | login for the message queue | change the password **before the first start** |
| `JWT_SECRET`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | sign the logins | **change all three** |
| `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | how long a login lasts | |
| `GATEWAY_SECRET` | proves that a request came through the gateway | **change** |
| `ENCRYPTION_KEY` | encrypts stored AI keys, 64 hex characters | **change, then keep it safe**: without it the stored AI keys cannot be read |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | send emails, such as *Forgot password* | **needed for real use.** Empty: no email leaves the computer, you read them at http://localhost:8025 |
| `APP_URL` | address of the app in emails | your web address |
| `AI_PROVIDER`, `GEMINI_API_KEY`, `GROQ_API_KEY`, … | AI service for all businesses, optional | an owner can also enter a key in *Settings → AI Assistant* |
| `AI_RETENTION_DAYS` | delete unused AI conversations after this many days | |

Make a new secret for each with:

```bash
openssl rand -hex 32
```

After a change, run `docker compose up -d` again. The database and RabbitMQ keep the password of the first start, so changing
it in `.env` later is not enough.

## Demo data (seeding)

Roles, permissions, settings and the first system account are created automatically at the first start. A business with
products and bills comes from one of these two sets. Use **one of them**, not both:

| | Supermarket (recommended) | Client demo |
|---|---|---|
| Business | Harvest Lane Supermarket | PeekMart |
| Content | 3 branches, 245 products, about 263,000 bills in one year | 3 branches, 51 products, about 9,800 bills in one year |
| Good for | testing, analytics, AI | showing the app; also has two more businesses |
| Time | about 1.5 minutes | about 4 minutes |
| Command | `node docker/seed/supermarket/index.js` | `node docker/seed/demo-data.js` |

Run the command in the main folder while the app is running. The data always ends today.

**Start again with fresh supermarket data** (this deletes all products, bills and customers):

```bash
node docker/seed/supermarket/index.js --reset
```

**Delete everything,** including users and settings:

```bash
docker compose down -v
docker compose up -d
```

## Settings worth knowing

Under *Settings*, for each business or branch:

| Area | What you choose |
|---|---|
| **Printing** | bills on 80 mm rolls or A4, quotations on A4 or 80 mm, how long a quotation is valid, its terms, and the authorised person with a drawn or uploaded signature |
| **Installment** | arrears interest per month (starts at 3 %), special tax on that interest (18 %) and free days (0). **Check these with your own rules before real use** |
| **AI Assistant** | which AI service answers |

Arrears interest = unpaid part × monthly rate ÷ 30 × days late. There is no interest on interest.

## Default logins

Sign in at http://localhost:3000. The password of all demo users is **`Demo@12345`**.

**Supermarket**

| Email | Role | Sees |
|---|---|---|
| **`owner@harvestlane.demo`** | Owner | the whole business. **Start here** |
| `colombo.manager@harvestlane.demo` | Branch manager | the Colombo branch; also `negombo.manager@` and `galle.manager@` |
| `colombo.cashier1@harvestlane.demo` | Cashier | the till; also `colombo.cashier2@` to `6@`, `negombo.cashier1@` to `4@`, `galle.cashier1@` to `3@` |
| `stock@harvestlane.demo` | Stock keeper | stock and purchases |
| `accounts@harvestlane.demo` | Accountant | finance and reports |
| `platform@harvestlane.demo` | Super admin | all businesses, users, subscriptions and the requests from the public page, but no sales |

**Client demo:** `owner@peekmart.demo`; the others are in [docs/client-demo.md](docs/client-demo.md).

**Other accounts**

| What | Login | Password |
|---|---|---|
| First system account, exists without demo data. Only for creating the first super admin | `system@internal.local` | `sYst3m!B00tStr4p2026` |
| PostgreSQL, `localhost:5433` | `POSTGRES_USER` from `.env` (`peek`) | `POSTGRES_PASSWORD` (`peek_dev_password`) |
| RabbitMQ, http://localhost:15672 | `RABBITMQ_USER` (`peek`) | `RABBITMQ_PASSWORD` (`peek_dev_password`) |

> These passwords are public in this repository. Never use the demo users on a server that others can reach, and change the
> password of the system account there.

## Daily use

| What | Command |
|---|---|
| Start | `docker compose up -d` |
| Stop, the data stays | `docker compose down` |
| See what happens | `docker compose logs -f core-business` |
| After changing a `package.json` | `docker compose up -d --build` |
| Fast pages for a presentation | `docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d --build` |
| Backend tests | `docker compose exec core-business sh -c "cd /app && npx jest --projects apps/core-business --coverage=false"`<br/>For the login and settings service: the same with `core-system` in both places |

Changes in the source code are active after a few seconds, without a restart.

**Branches:** work on `development`; `release` is made from it for a deployment. Do not work on `main`.

## Server

The server runs the `release` branch with `docker-compose.prod.yml`: production builds, no test
mailbox, and only nginx is reachable from the internet. Tested next to other Docker projects.

**First time**

1. Point the domain to the server (DNS `A` record) and add the server's public SSH key to the
   repository as a read-only deploy key.
2. Clone and configure. `APP_URL` must be the real address, for example `https://kishobigan.tech`:
   ```bash
   git clone -b release <repository> /opt/peek-erp && cd /opt/peek-erp
   cp .env.example .env && chmod 600 .env   # then enter the values
   ```
3. To take over existing data: run `sh docker/backup.sh` on the old computer, copy the folder it
   prints to the server's `backups/`, and before the first start run
   `COMPOSE_FILE=docker-compose.prod.yml sh docker/restore.sh backups/<folder>`.
   `ENCRYPTION_KEY` must be the same as before, otherwise saved AI keys cannot be read.
4. Start with `sh docker/deploy.sh`, then set up nginx and the certificate as written in
   `docker/nginx/peek-erp.conf`.
5. A server for a single client: set `PUBLIC_SITE=false` in `.env`. The address then opens the
   login, and nobody from outside can sign up or send the contact form. For SMS receipts enter the
   notify.lk account in `NOTIFY_LK_*`.

**Update:** merge `development` into `release`, push, then run `sh docker/deploy.sh` on the server.
It makes a backup of the data first. Backups stay in `backups/`; copy them to another place too.

## If something does not work

| Problem | Solution |
|---|---|
| *port is already allocated* | Another program uses the port. Stop it; for PostgreSQL, change `POSTGRES_HOST_PORT` in `.env` |
| The first visit of a page is slow | Normal during development: each page is built at its first visit. Use the presentation command above |
| Login fails right after the start | Wait until all services are running: `docker compose ps` and `docker compose logs core-system` |
| *the business database already has data* | Demo data is already loaded. Add `--reset` to delete and load it again |
| The AI answers without explanation | No AI service is chosen: *Settings → AI Assistant* |

## More documentation

| Page | Content |
|---|---|
| [docs/database](docs/database/README.md) | all tables and diagrams |
| [docs/ai-assistant.md](docs/ai-assistant.md) | AI services and their cost, prompts, approvals, how tokens are saved |
| [docs/subscriptions.md](docs/subscriptions.md) | plans, grace period and block, payments, reminders |
| [docs/client-demo.md](docs/client-demo.md) | PeekMart demo: logins, role model, what to show |
| [docker/seed/supermarket](docker/seed/supermarket/README.md) | supermarket data, with planted situations to test against |
| [docs/development.md](docs/development.md) | notes for developers, known behaviour, changes to the original project |
