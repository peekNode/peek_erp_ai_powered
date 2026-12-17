# Subscriptions

What a business pays for using PeekERP, and what happens when it does not.

## Plans

| | Starter | Professional | Enterprise |
| --- | --- | --- | --- |
| Price (LKR) | 5,000 a month or 50,000 a year | 10,000 a month or 100,000 a year | agreed |
| Active users | 2 | 10 | agreed |
| Active branches | 1 | 3 | agreed |
| Modules | core | all | all |
| Reports | daily sales, product sales, current stock, low stock | all | all |
| AI assistant | 200,000 tokens a month | 2,000,000 | agreed |
| Support | standard | priority | dedicated |

"Core" is everything except hire purchase and the analytics page. The super admin can change plans under
**Subscriptions → Plans**, and agree on other limits, another price or another end date with a single business under
**Subscriptions → Businesses → Change**. "Support" is shown only; the system does nothing with it.

The public page shows the plans that are active and "offered to businesses", with their current prices (new ones appear
within five minutes). It reads them without a login from `GET /api/v1/subscription-plans/public`.

## From the last paid day to the block

All days are days in Sri Lanka. Access follows from the dates alone, so it is also right when the reminder job did not run.

| State | When | What happens |
| --- | --- | --- |
| none | no plan yet | users can sign in, the owner can buy a plan; the shop modules are closed |
| active | until the last paid day | everything works |
| ending soon | last 7 days (monthly) or 30 days (yearly, agreed) | yellow banner; messages 7, 3, 1 and 0 days before, yearly also 30 and 14 |
| grace | 7 days after the end | everything works; red banner; a message every day |
| blocked | after that | nobody of the business can sign in, and existing logins stop within about 15 seconds |

- Banners and messages go to the owner, the admins and the super admins. Owners also get an email. Other staff see nothing.
- Admins and super admins belong to no business, so a block never affects them.
- A cancelled subscription works until its last paid day and has no grace period.
- A blocked owner cannot pay in the system. The super admin renews under **Subscriptions → Businesses → Renew**.

## Paying

- **Bank transfer**: the owner uploads the receipt, the super admin approves it, and the plan starts or continues.
- **Card**: through Stripe. Needs `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`; the webhook is `/api/v1/stripe/webhook`.
- **Cash or cheque**: the super admin renews and enters the amount.

A renewal continues at the old end: paying early loses nothing, and paying in the grace period does not add free days.
After a block the new period starts on the day of the payment. When the plan changes, the remaining paid days are
converted at the new price.

## In the code

| | |
| --- | --- |
| dates and states | `core-system/src/modules/subscription/utils/period.js` |
| who may sign in, limits, modules | `.../services/subscriptionAccess.service.js` |
| paying, renewing, changing | `.../services/subscription.service.js` |
| reminders, every hour | `.../jobs/subscriptionExpiry.job.js` |
| block for every request | `api-gateway/src/middlewares/subscription-guard.middleware.js` |
