# Peek Intelligence (AI assistant)

[Back to the README](../README.md)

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
