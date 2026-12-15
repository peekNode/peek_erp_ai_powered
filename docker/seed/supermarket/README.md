# One year of a busy supermarket

Test data for **Harvest Lane Supermarket** (fictional): 3 branches, 245 products, 18 suppliers, about
2,600 customers and 263,000 bills (1.8 million lines) over the 365 days up to today.

```bash
node docker/seed/supermarket/index.js            # load into an empty business database (about 1.5 min)
node docker/seed/supermarket/index.js --reset    # DELETE all business data, then load again up to today
node docker/seed/supermarket/index.js --check    # only run the 16 consistency checks
```

`SCALE=0.2` makes a quieter shop, `DAYS=90` a shorter history, `SEED=7` a different year. Do not mix it
with `demo-data.js` in the same database: this one needs an empty business database.

## Logins (password `Demo@12345`)

| Login | Sees |
|---|---|
| `owner@harvestlane.demo` | the whole business |
| `colombo.manager@`, `negombo.manager@`, `galle.manager@harvestlane.demo` | their own branch |
| `stock@harvestlane.demo`, `accounts@harvestlane.demo` | stock and purchasing / finance and reports |
| `colombo.cashier1`-`6@`, `negombo.cashier1`-`4@`, `galle.cashier1`-`3@harvestlane.demo` | the till |
| `platform@harvestlane.demo` | super admin (platform only) |

## Planted situations (known answers for testing reports and AI)

| What | When | Where to see it |
|---|---|---|
| A competitor opens next to Galle: sales drop about a quarter, partly recover after a campaign | from 10 Aug 2026, campaign 15 Oct | Galle revenue, profit close to zero |
| Cashier Jerome Mendis (`negombo.cashier3`) refunds far more cash bills than anyone, without a customer, and enters the refunds personally | from 15 Jul 2026 | sales returns |
| The same supplier order is received and paid twice | 6 Oct 2026, Colombo, SparkHome Lanka | purchases |
| Milk powder shortage, then empty shelves | 8-28 Jun 2026 | product sales, stock movements |
| Galle orders too much bread and throws it away | from 1 Jun 2026 | expired stock adjustments |
| Rice cost +12 % but the price follows late and only +6 % | Sep 2026 | margin on rice |
| Protein Yoghurt Drink is launched and takes off | 1 May 2026 | product trend |
| Berry Soda loses most of its sales | all year | product trend |
| Dinner sets and crystal bowls hardly sell | all year | dead stock |
| Razors, dark chocolate and deodorant go missing in Colombo | monthly stock counts | audit corrections |
| CareLine Distributors sends most of the faulty goods | all year | supplier returns |
| Three trade customers stop paying | from mid-2026 | overdue credits |
| Snack promotion (15 % off) | 20-26 Jul 2026 | discounts, snack sales |
| Power cut in Colombo / flood in Negombo | 17 Jun / 8-9 Nov 2026 | daily sales |

Also in the data: weekday, payday and time-of-day patterns, Christmas, Avurudu (shops closed 14 April),
Ramadan, Valentine's Day, school terms, hot and rainy seasons, less meat on full-moon days, card payments
growing, and products that are bought together (rice + lentils, tea + sugar, bread + margarine).

Quantities are whole packs: the app stores "items sold per day" as a whole number, so 1.5 kg lines
would break its daily analytics.

## Files

`catalogue.js` products and suppliers, `scenarios.js` calendar and planted situations, `setup.js` business
and staff (through the API), `generate.js` the day-by-day simulation, `indexes.sql` database indexes,
`index.js` loading, daily analytics and checks.
