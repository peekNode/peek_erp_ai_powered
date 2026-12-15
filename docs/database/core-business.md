<!-- Written by generate.js. Change describe.js instead of this file. -->
# Business database

The daily work of the shops: products, stock, sales, purchases, customers and money. Owned by the `core-business` service. Its second part, the [AI tables](ai.md), is in the `ai` schema of the same database.

Database `peek_erp_core_business`, schema `public`, 37 tables. [Back to the overview](README.md)

- **→** link enforced by the database (solid line) · **⇢** link kept correct by the app only (dashed line)
- Diagrams show keys and main columns; the tables below them show everything.

| Area | Tables |
|---|---|
| [Products and stock](#products-and-stock) | [products](#products), [categories](#categories), [sub_categories](#sub_categories), [brands](#brands), [current_stocks](#current_stocks), [stock_movements](#stock_movements), [stock_adjustments](#stock_adjustments), [stock_adjustment_items](#stock_adjustment_items), [daily_analytics](#daily_analytics) |
| [Sales](#sales) | [sales](#sales), [sales_items](#sales_items), [non_stock_sale_items](#non_stock_sale_items), [quotations](#quotations), [quotation_items](#quotation_items), [sales_returns](#sales_returns), [sales_return_items](#sales_return_items) |
| [Purchases and suppliers](#purchases-and-suppliers) | [suppliers](#suppliers), [supplier_contacts](#supplier_contacts), [supplier_contracts](#supplier_contracts), [purchases](#purchases), [purchase_items](#purchase_items), [purchase_returns](#purchase_returns), [purchase_return_items](#purchase_return_items) |
| [Customers and installments](#customers-and-installments) | [customers](#customers), [loyalty_points](#loyalty_points), [loyalty_points_history](#loyalty_points_history), [installment_plans](#installment_plans), [installment_contracts](#installment_contracts), [installment_payments](#installment_payments), [installment_receipts](#installment_receipts) |
| [Money](#money) | [banks](#banks), [bank_transactions](#bank_transactions), [cash_transactions](#cash_transactions), [cheques](#cheques), [credits](#credits), [credit_payments](#credit_payments) |
| [Numbers](#numbers) | [number_counters](#number_counters) |

## Products and stock

A product has no stock itself. Each delivery makes a **batch** in `current_stocks` with its own cost, price and expiry date. `stock_movements` is the diary: every unit in or out has a line.

```mermaid
erDiagram
  categories ||--o{ products : "category_uuid"
  sub_categories |o--o{ products : "sub_category_uuid"
  brands |o--o{ products : "brand_uuid"
  products {
    uuid uuid PK
    varchar product_code
    uuid category_uuid FK
    uuid sub_category_uuid FK
    uuid brand_uuid FK
    varchar name
  }
  categories {
    uuid uuid PK
    varchar category_code
    varchar name
  }
  categories ||--o{ sub_categories : "category_uuid"
  sub_categories {
    uuid uuid PK
    varchar sub_category_code
    uuid category_uuid FK
    varchar name
  }
  brands {
    uuid uuid PK
    varchar brand_code
    varchar name
  }
  products ||--o{ current_stocks : "product_uuid"
  current_stocks {
    uuid uuid PK
    varchar stock_code
    uuid product_uuid FK
    numeric available_quantity
  }
  products ||--o{ stock_movements : "product_uuid"
  sales |o..o{ stock_movements : "reference_uuid"
  purchases |o..o{ stock_movements : "reference_uuid"
  purchase_returns |o..o{ stock_movements : "reference_uuid"
  sales_returns |o..o{ stock_movements : "reference_uuid"
  stock_adjustments |o..o{ stock_movements : "reference_uuid"
  stock_movements {
    uuid uuid PK
    varchar movement_code
    uuid product_uuid FK
    enum movement_type
    numeric quantity
    varchar reference_type
    uuid reference_uuid
  }
  stock_adjustments {
    uuid uuid PK
    varchar adjustment_code
    enum adjustment_type
    varchar connected_party_type
    enum status
  }
  stock_adjustments ||--o{ stock_adjustment_items : "stock_adjustment_uuid"
  products ||--o{ stock_adjustment_items : "product_uuid"
  current_stocks |o..o{ stock_adjustment_items : "stock_uuid"
  stock_adjustment_items {
    uuid uuid PK
    varchar adjustment_item_code
    uuid stock_adjustment_uuid FK
    uuid product_uuid FK
    uuid stock_uuid
    numeric quantity
    enum adjustment_type
  }
  daily_analytics {
    uuid uuid PK
    enum status
  }
```

#### products

The product list, shared by all branches of a business.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `product_code` | varchar(30) | yes |  | Readable number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `category_uuid` | uuid | yes | → [categories](#categories), deleted with it | Category |
| `sub_category_uuid` | uuid |  | → [sub_categories](#sub_categories), emptied when it is deleted | Sub-category |
| `brand_uuid` | uuid |  | → [brands](#brands), emptied when it is deleted | Brand |
| `name` | varchar(150) | yes |  | Name |
| `sku` | varchar(50) |  |  | Own article number |
| `barcode` | varchar(50) |  |  | Barcode |
| `slug` | varchar(150) |  |  | Name for web addresses |
| `unit` | varchar(30) | yes |  | Sold per piece, kg, pack… |
| `description` | text |  |  | Free text |
| `is_expiry_enabled` | boolean |  |  | Has an expiry date |
| `is_warranty_enabled` | boolean |  |  | Has a warranty |
| `is_installment_enabled` | boolean |  |  | Can be paid in installments |
| `expiry_alert_days` | integer |  |  | Warn this many days before |
| `low_stock_threshold` | integer |  |  | Warn at this quantity |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

#### categories

Product groups.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `category_code` | varchar(30) | yes |  | Readable number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `name` | varchar(150) | yes |  | Name |
| `description` | varchar(255) |  |  | Free text |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

#### sub_categories

Finer groups inside a category.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `sub_category_code` | varchar(30) | yes |  | Readable number |
| `category_uuid` | uuid | yes | → [categories](#categories), deleted with it | The category |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `name` | varchar(150) | yes |  | Name |
| `description` | varchar(255) |  |  | Free text |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

#### brands

Brands.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `brand_code` | varchar(30) | yes |  | Readable number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `name` | varchar(150) | yes |  | Name |
| `description` | varchar(255) |  |  | Free text |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

#### current_stocks

One batch of a product in one branch, with what is left of it. Empty batches stay, because bills point to them.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `stock_code` | varchar(30) |  |  | Readable number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid | yes | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `product_uuid` | uuid | yes | → [products](#products), deleted with it | The product |
| `expiry_date` | date |  |  | Best before |
| `purchase_price` | numeric(15,2) |  |  | Cost per unit |
| `selling_price` | numeric(15,2) | yes |  | Selling price per unit |
| `min_price` | numeric(15,2) |  |  | Lowest price allowed |
| `last_price` | numeric(15,2) |  |  | Last price, for reference only |
| `available_quantity` | numeric(10,2) | yes |  | Units left |

Standard columns: `created_at`, `updated_at`

Indexes: `(branch_id) WHERE (available_quantity > (0))` · `(product_uuid, branch_id)`

#### stock_movements

Every unit that came in or went out, and why. The largest table; lines are never changed.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `movement_code` | varchar(30) | yes |  | Readable number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid | yes | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `product_uuid` | uuid | yes | → [products](#products), deleted with it | The product |
| `movement_type` | enum | yes |  | Cause: `sale`, `purchase`, `adjustment`, `transfer` |
| `movement_direction` | enum | yes |  | In or out: `in`, `out` |
| `quantity` | numeric(10,2) | yes |  | How many units |
| `reference_type` | varchar(30) |  |  | What `reference_uuid` points to |
| `reference_uuid` | uuid |  | ⇢ [sales](#sales) for `sale`<br>⇢ [purchases](#purchases) for `purchase`<br>⇢ [purchase_returns](#purchase_returns) for `purchase_return`<br>⇢ [sales_returns](#sales_returns) for `sales_return`<br>⇢ [stock_adjustments](#stock_adjustments) for `stock_adjustment` | The record behind it, see type |
| `remarks` | varchar(255) |  |  | Note |

Standard columns: `created_at`, `created_by`

Indexes: `(business_id, created_at DESC)` · `(business_id, movement_code)` · `(product_uuid, created_at DESC)` · `(reference_uuid)`

#### stock_adjustments

A correction, write-off or transfer between branches. Stock changes only after approval.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `adjustment_code` | varchar(30) | yes |  | Readable number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid | yes | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `adjustment_type` | enum |  |  | Cause: `expired_disposal`, `branch_transfer`, `supplier_return`, `damage_write_off`, `audit_correction`, `stock_addition` |
| `destination_branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Receiving branch of a transfer |
| `connected_party_type` | varchar(30) |  |  | What `connected_party_uuid` points to |
| `connected_party_uuid` | uuid |  |  | Customer or supplier, see type |
| `reason` | varchar(255) | yes |  | Why, in words |
| `total_loss_amount` | numeric(15,2) |  |  | Value that was lost |
| `status` | enum |  |  | Present state: `pending`, `approved`, `rejected` |
| `remarks` | varchar(255) |  |  | Note |
| `approved_at` | timestamptz |  |  | When it was approved |
| `approved_by` | uuid |  | ⇢ [users](core-system.md#users) | User who approved it |

Standard columns: `created_by`, `created_at`, `updated_at`

Indexes: unique `(business_id, adjustment_code)`

#### stock_adjustment_items

Products of an adjustment.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `adjustment_item_code` | varchar(30) |  |  | Readable number |
| `stock_adjustment_uuid` | uuid | yes | → [stock_adjustments](#stock_adjustments), deleted with it | The adjustment |
| `product_uuid` | uuid | yes | → [products](#products), blocks deleting | The product |
| `stock_uuid` | uuid |  | ⇢ [current_stocks](#current_stocks) | The stock batch |
| `quantity` | numeric(10,2) | yes |  | How many units |
| `adjustment_type` | enum | yes |  | More or less: `increase`, `decrease` |
| `purchase_price` | numeric(15,2) |  |  | Cost per unit |

Indexes: `(stock_adjustment_uuid)`

#### daily_analytics

Totals per branch and day, worked out in advance so that reports are fast. Can be rebuilt from the other tables.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `analytics_date` | date | yes |  | The day |
| `total_sales_amount` | numeric(18,2) |  |  | Sales |
| `total_orders_count` | integer |  |  | Bills |
| `total_items_sold` | integer |  |  | Units sold |
| `average_order_value` | numeric(18,2) |  |  | Average bill |
| `cash_sales_amount` | numeric(18,2) |  |  | Paid in cash |
| `card_sales_amount` | numeric(18,2) |  |  | Paid by card |
| `online_sales_amount` | numeric(18,2) |  |  | Paid online |
| `credit_sales_amount` | numeric(18,2) |  |  | Sold on credit |
| `total_expense_amount` | numeric(18,2) |  |  | Expenses |
| `gross_profit_amount` | numeric(18,2) |  |  | Sales less cost of the goods |
| `net_profit_amount` | numeric(18,2) |  |  | Gross profit less expenses |
| `total_customers_count` | integer |  |  | Customers |
| `new_customers_count` | integer |  |  | New customers |
| `total_credit_given` | numeric(18,2) |  |  | New credit |
| `total_credit_collected` | numeric(18,2) |  |  | Credit paid back |
| `outstanding_credit_amount` | numeric(18,2) |  |  | Credit still open |
| `status` | enum |  |  | Present state: `draft`, `calculated`, `finalized`, `locked` |
| `calculated_at` | timestamptz |  |  | When it was worked out |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: unique `(business_id, branch_id, analytics_date) WHERE (deleted_at IS NULL)`

## Sales

`total_amount = gross_amount − total_discount`. A return never changes the bill; it makes a record of its own.

```mermaid
erDiagram
  customers |o--o{ sales : "customer_uuid"
  sales {
    uuid uuid PK
    varchar sales_no
    uuid customer_uuid FK
    numeric total_amount
    enum status
  }
  sales ||--o{ sales_items : "sales_uuid"
  current_stocks ||--o{ sales_items : "stock_uuid"
  products |o--o{ sales_items : "product_uuid"
  sales_items {
    uuid uuid PK
    varchar sales_item_code
    uuid sales_uuid FK
    uuid stock_uuid FK
    uuid product_uuid FK
    numeric quantity
  }
  sales ||--o{ non_stock_sale_items : "sales_uuid"
  non_stock_sale_items {
    uuid uuid PK
    uuid sales_uuid FK
    varchar name
    numeric quantity
  }
  quotations {
    uuid uuid PK
    varchar quotation_no
    numeric total_amount
    varchar status
  }
  quotations ||--o{ quotation_items : "quotation_uuid"
  quotation_items {
    uuid uuid PK
    uuid quotation_uuid FK
    varchar name
    numeric quantity
  }
  sales ||--o{ sales_returns : "sales_id"
  customers |o--o{ sales_returns : "customer_id"
  sales_returns {
    uuid uuid PK
    varchar sales_return_code
    uuid sales_id FK
    uuid customer_id FK
  }
  sales_returns ||--o{ sales_return_items : "sales_return_id"
  current_stocks |o..o{ sales_return_items : "stock_uuid"
  products |o..o{ sales_return_items : "product_uuid"
  products |o--o{ sales_return_items : "product_id"
  sales_return_items {
    uuid uuid PK
    varchar sales_return_items_code
    uuid sales_return_id FK
    uuid stock_uuid
    uuid product_uuid
    uuid product_id FK
    numeric quantity
  }
```

#### sales

A bill.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `sales_no` | varchar(30) | yes |  | Bill number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid | yes | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `customer_uuid` | uuid |  | → [customers](#customers), emptied when it is deleted | The customer |
| `total_amount` | numeric(15,2) | yes |  | To pay |
| `total_discount` | numeric(15,2) |  |  | Discount |
| `gross_amount` | numeric(15,2) | yes |  | Before discount |
| `payment_method` | enum |  |  | Way of paying: `cash`, `bank`, `credit`, `cheque` |
| `status` | enum |  |  | Present state: `draft`, `completed`, `cancelled`, `returned`, `partially_returned` |
| `sold_at` | timestamptz | yes |  | Time of sale |
| `checkout_status` | enum | yes |  | Finished in the checkout queue or still waiting: `pending`, `checked_out` |
| `checkout_by` | uuid |  | ⇢ [users](core-system.md#users) | Who finished it |
| `checkout_at` | timestamptz |  |  | When it was finished |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(branch_id, (((sold_at AT TIME ZONE 'UTC'))))` · `(branch_id, sold_at DESC)` · `(business_id, created_at DESC)` · unique `(business_id, sales_no)` · `(business_id, sold_at DESC)` · `(customer_uuid)`

#### sales_items

Products on a bill. Points to the batch, so the true cost of each sale is known.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `sales_item_code` | varchar(30) |  |  | Readable number |
| `sales_uuid` | uuid | yes | → [sales](#sales), deleted with it | The bill |
| `stock_uuid` | uuid | yes | → [current_stocks](#current_stocks), blocks deleting | The stock batch |
| `product_uuid` | uuid |  | → [products](#products), emptied when it is deleted | The product, kept here for fast reports |
| `quantity` | numeric(10,2) | yes |  | How many units |
| `discount_per_unit` | numeric(10,2) |  |  | Discount per unit |
| `selling_price` | numeric(15,2) | yes |  | Price per unit at that time |

Indexes: `(product_uuid)` · `(sales_uuid)` · `(stock_uuid)`

#### non_stock_sale_items

Lines for things that are not in the product list, such as a delivery charge.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `sales_uuid` | uuid | yes | → [sales](#sales), deleted with it | The bill |
| `name` | varchar(255) | yes |  | Name |
| `unit` | varchar(50) |  |  | Unit |
| `quantity` | numeric(10,2) | yes |  | How many units |
| `cost_per_unit` | numeric(15,2) | yes |  | Cost |
| `discount_per_unit` | numeric(10,2) |  |  | Discount per unit |
| `selling_price` | numeric(15,2) | yes |  | Selling price per unit |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(sales_uuid)`

#### quotations

Offers to a customer. They change neither stock nor money until a bill is made from them.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `quotation_no` | varchar(30) | yes |  | Quotation number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `customer_uuid` | uuid |  |  | The customer |
| `customer_name` | varchar(150) |  |  | Name if the customer is not registered |
| `gross_amount` | numeric(15,2) | yes |  | Before discount |
| `total_discount` | numeric(15,2) | yes |  | Discount |
| `total_amount` | numeric(15,2) | yes |  | Offer |
| `valid_until` | date | yes |  | Last valid day |
| `notes` | varchar(500) |  |  | Terms |
| `with_signature` | boolean | yes |  | Printed with the authorised signature |
| `status` | varchar(20) | yes |  | `open`, `converted` or `cancelled` |
| `sale_uuid` | uuid |  |  | The bill made from it |

Standard columns: `created_by`, `created_at`, `updated_at`

Indexes: `(business_id, created_at)` · unique `(business_id, quotation_no)`

#### quotation_items

Lines of a quotation. Names and prices are copied, so a printed quotation never changes.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `quotation_uuid` | uuid | yes | → [quotations](#quotations), deleted with it | The quotation |
| `line_number` | integer | yes |  | Order on the paper |
| `stock_uuid` | uuid |  |  | The stock batch; empty for things that are not in stock |
| `product_uuid` | uuid |  |  | The product |
| `name` | varchar(255) | yes |  | Name |
| `sku` | varchar(100) |  |  | Product code |
| `unit` | varchar(50) |  |  | Unit |
| `quantity` | numeric(10,2) | yes |  | How many units |
| `selling_price` | numeric(15,2) | yes |  | Selling price per unit |
| `discount_per_unit` | numeric(15,2) | yes |  | Discount per unit |
| `cost_per_unit` | numeric(15,2) |  |  | Cost, only for things that are not in stock |

Indexes: `(quotation_uuid)`

#### sales_returns

Goods brought back by a customer.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `sales_return_code` | varchar(30) | yes |  | Readable number |
| `sales_id` | uuid | yes | → [sales](#sales), deleted with it | The bill |
| `business_id` | uuid |  | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `customer_id` | uuid |  | → [customers](#customers), emptied when it is deleted | The customer |
| `notes` | text |  |  | Note |
| `return_date` | timestamptz | yes |  | When |
| `total_return_amount` | numeric(15,2) |  |  | Value |
| `refund_method` | enum | yes |  | How the money goes back: `cash`, `bank_transfer`, `credit_note`, `wallet` |
| `refund_status` | enum |  |  | State of the refund: `pending`, `processed`, `failed` |
| `approval_status` | enum |  |  | Decision on the return: `pending`, `approved`, `rejected` |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: unique `(business_id, sales_return_code)` · `(sales_id)`

#### sales_return_items

Products of a return.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `sales_return_items_code` | varchar(30) |  |  | Readable number |
| `sales_return_id` | uuid | yes | → [sales_returns](#sales_returns), deleted with it | The return |
| `stock_uuid` | uuid |  | ⇢ [current_stocks](#current_stocks) | The stock batch |
| `product_uuid` | uuid |  | ⇢ [products](#products) | The product |
| `product_id` | uuid |  | → [products](#products), emptied when it is deleted | Same as `product_uuid`, this one is the enforced link |
| `quantity` | numeric(10,2) | yes |  | How many units |
| `unit_price` | numeric(15,2) | yes |  | Price per unit |
| `return_reason` | varchar(255) | yes |  | Why |
| `condition_status` | enum | yes |  | Condition of the returned goods: `good`, `damaged`, `expired`, `defective` |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(sales_return_id)`

## Purchases and suppliers

`draft → ordered → received`. Stock is added when an order is received, not when it is placed.

```mermaid
erDiagram
  suppliers {
    uuid uuid PK
    varchar supplier_code
    varchar name
    varchar status
  }
  suppliers ||--o{ supplier_contacts : "supplier_uuid"
  supplier_contacts {
    uuid uuid PK
    varchar contact_code
    uuid supplier_uuid FK
    varchar name
  }
  suppliers ||--o{ supplier_contracts : "supplier_uuid"
  supplier_contacts |o--o{ supplier_contracts : "contact_person_uuid"
  supplier_contracts {
    uuid uuid PK
    varchar contract_code
    uuid supplier_uuid FK
    uuid contact_person_uuid FK
    enum status
  }
  suppliers ||--o{ purchases : "supplier_uuid"
  purchases {
    uuid uuid PK
    varchar purchase_no
    uuid supplier_uuid FK
    numeric total_amount
    enum status
  }
  purchases ||--o{ purchase_items : "purchase_uuid"
  products ||--o{ purchase_items : "stock_uuid"
  purchase_items {
    uuid uuid PK
    varchar purchase_item_code
    uuid purchase_uuid FK
    uuid stock_uuid FK
    numeric quantity
    varchar price_code
  }
  purchases ||--o{ purchase_returns : "purchase_id"
  suppliers ||--o{ purchase_returns : "supplier_id"
  purchase_returns {
    uuid uuid PK
    uuid purchase_id FK
    uuid supplier_id FK
  }
  purchase_returns ||--o{ purchase_return_items : "purchase_return_id"
  products ||--o{ purchase_return_items : "product_id"
  purchase_return_items {
    uuid uuid PK
    uuid purchase_return_id FK
    uuid product_id FK
    numeric quantity
  }
```

#### suppliers

Companies the goods come from.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `supplier_code` | varchar(50) | yes |  | Readable number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `name` | varchar(150) | yes |  | Name |
| `phone` | varchar(20) |  |  | Phone number |
| `email` | varchar(100) |  |  | Email address |
| `status` | varchar(20) |  |  | Present state |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: unique `(business_id, supplier_code)`

#### supplier_contacts

People at a supplier.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `contact_code` | varchar(20) | yes |  | Readable number |
| `supplier_uuid` | uuid | yes | → [suppliers](#suppliers), deleted with it | The supplier |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `name` | varchar(100) | yes |  | Name |
| `phone` | varchar(20) |  |  | Phone number |
| `email` | varchar(100) |  |  | Email address |
| `designation` | varchar(50) |  |  | Job title |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

#### supplier_contracts

Agreements with a supplier.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `contract_code` | varchar(30) | yes |  | Readable number |
| `supplier_uuid` | uuid | yes | → [suppliers](#suppliers), deleted with it | The supplier |
| `contact_person_uuid` | uuid |  | → [supplier_contacts](#supplier_contacts), emptied when it is deleted | Contact person |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `start_date` | date | yes |  | First day |
| `end_date` | date | yes |  | Last day |
| `version` | integer |  |  | Goes up with every change |
| `status` | enum |  |  | Present state: `active`, `expired`, `cancelled` |
| `cancel_reason` | varchar(255) |  |  | Why it was cancelled |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

#### purchases

An order or delivery.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `purchase_no` | varchar(30) | yes |  | Order number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid | yes | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `supplier_uuid` | uuid | yes | → [suppliers](#suppliers), blocks deleting | The supplier |
| `total_amount` | numeric(15,2) | yes |  | To pay |
| `total_discount` | numeric(15,2) |  |  | Discount |
| `gross_amount` | numeric(15,2) | yes |  | Before discount |
| `status` | enum |  |  | Present state: `draft`, `ordered`, `received`, `cancelled`, `returned`, `partially_returned` |
| `purchased_at` | timestamptz |  |  | When |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: unique `(business_id, purchase_no)` · `(business_id, purchased_at DESC)` · `(supplier_uuid)`

#### purchase_items

Products of an order, with cost and planned price.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `purchase_item_code` | varchar(30) |  |  | Readable number |
| `purchase_uuid` | uuid | yes | → [purchases](#purchases), deleted with it | The order |
| `stock_uuid` | uuid | yes | → [products](#products), blocks deleting | **The product**, not a batch, despite its name |
| `quantity` | numeric(10,2) | yes |  | How many units |
| `discount_per_item` | numeric(10,2) |  |  | Discount per unit |
| `purchase_price` | numeric(15,2) | yes |  | Cost per unit |
| `price_code` | varchar(50) |  |  | Cost in secret letters, for the price label |
| `selling_price` | numeric(15,2) |  |  | Selling price per unit |
| `min_price` | numeric(15,2) |  |  | Lowest price allowed |
| `last_price` | numeric(15,2) |  |  | Last price, for reference only |
| `expiry_date` | date |  |  | Best before |

Indexes: `(purchase_uuid)` · `(stock_uuid)`

#### purchase_returns

Goods sent back to a supplier.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `purchase_return_id` | varchar(30) | yes |  | Readable number |
| `purchase_id` | uuid | yes | → [purchases](#purchases), deleted with it | The order |
| `supplier_id` | uuid | yes | → [suppliers](#suppliers), blocks deleting | The supplier |
| `return_date` | timestamptz | yes |  | When |
| `total_return_amount` | numeric(15,2) |  |  | Value |
| `reason` | varchar(255) | yes |  | Why, in words |
| `approval_status` | enum |  |  | Decision on the return: `pending`, `approved`, `rejected` |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: unique `(supplier_id, purchase_return_id)`

#### purchase_return_items

Products sent back.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `purchase_return_item_id` | varchar(30) |  |  | Readable number |
| `purchase_return_id` | uuid | yes | → [purchase_returns](#purchase_returns), deleted with it | The return |
| `product_id` | uuid | yes | → [products](#products), blocks deleting | The product |
| `quantity` | numeric(10,2) | yes |  | How many units |
| `unit_cost` | numeric(15,2) | yes |  | Cost per unit |
| `condition_status` | enum | yes |  | Condition of the returned goods: `good`, `damaged`, `expired`, `defective` |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

## Customers and installments

An installment contract belongs to one bill and is split into monthly payments. The customer may pay any amount: the oldest open month first, in it the special tax, the arrears interest, then the instalment. What is left reduces the next months.

```mermaid
erDiagram
  customers {
    uuid uuid PK
    varchar customer_code
    varchar name
  }
  customers ||--o| loyalty_points : "customer_uuid"
  loyalty_points {
    uuid uuid PK
    uuid customer_uuid FK, UK
  }
  loyalty_points ||--o{ loyalty_points_history : "loyalty_uuid"
  customers ||--o{ loyalty_points_history : "customer_uuid"
  loyalty_points_history {
    uuid uuid PK
    varchar history_code
    uuid loyalty_uuid FK
    uuid customer_uuid FK
    enum transaction_type
  }
  products ||--o{ installment_plans : "product_uuid"
  purchase_items |o..o{ installment_plans : "purchase_item_uuid"
  installment_plans {
    uuid uuid PK
    varchar plan_code
    uuid product_uuid FK
    uuid purchase_item_uuid
  }
  sales ||--o{ installment_contracts : "sale_uuid"
  customers |o--o{ installment_contracts : "customer_uuid"
  installment_plans |o--o{ installment_contracts : "plan_uuid"
  products |o--o{ installment_contracts : "product_uuid"
  current_stocks |o..o{ installment_contracts : "stock_uuid"
  installment_contracts {
    uuid uuid PK
    varchar contract_code
    uuid sale_uuid FK
    uuid customer_uuid FK
    uuid plan_uuid FK
    uuid product_uuid FK
    uuid stock_uuid
    enum status
  }
  installment_contracts ||--o{ installment_payments : "contract_uuid"
  installment_payments {
    uuid uuid PK
    uuid contract_uuid FK
    numeric amount
    enum status
  }
  installment_receipts {
    uuid uuid PK
    varchar receipt_code
    numeric amount
  }
```

#### customers

Registered customers. A walk-in sale has no customer.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `customer_code` | varchar(30) | yes |  | Readable number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `name` | varchar(150) | yes |  | Name |
| `phone` | varchar(20) |  |  | Phone number |
| `email` | varchar(150) |  |  | Email address |
| `address` | varchar(255) |  |  | Postal address |
| `badge` | varchar(30) |  |  | Loyalty level, such as silver or gold |

Standard columns: `created_at`, `created_by`, `updated_at`, `updated_by`, `deleted_at`

Indexes: unique `(business_id, customer_code)`

#### loyalty_points

Present points of a customer, one line each.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `customer_uuid` | uuid | yes | unique<br>→ [customers](#customers), deleted with it | The customer |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `points_balance` | integer |  |  | Points left |
| `redeemed_points` | integer |  |  | Points used so far |

Standard columns: `created_at`, `updated_at`

Indexes: unique `(customer_uuid)`

#### loyalty_points_history

Every point earned or used.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `history_code` | varchar(30) |  |  | Readable number |
| `loyalty_uuid` | uuid | yes | → [loyalty_points](#loyalty_points), blocks deleting | The points account |
| `customer_uuid` | uuid | yes | → [customers](#customers), deleted with it | The customer |
| `transaction_type` | enum | yes |  | Earned or used: `earn`, `redeem` |
| `points` | integer | yes |  | How many |
| `reason` | varchar(255) | yes |  | Why, in words |
| `processed_by` | uuid | yes | ⇢ [users](core-system.md#users) | User who did it |
| `processed_at` | timestamptz |  |  | When |

Indexes: `(customer_uuid, processed_at DESC)` · `(history_code)`

#### installment_plans

Offer to pay a product in installments.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `plan_code` | varchar(30) | yes |  | Readable number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `product_uuid` | uuid | yes | → [products](#products), deleted with it | The product |
| `purchase_item_uuid` | uuid |  | ⇢ [purchase_items](#purchase_items) | The delivery that started the plan |
| `base_selling_price` | numeric(15,2) | yes |  | Price without interest |
| `down_payment` | numeric(15,2) | yes |  | Paid at once |
| `period_months` | integer | yes |  | Number of months |
| `interest_rate` | numeric(6,4) | yes |  | Interest per year in percent |
| `monthly_payment` | numeric(15,2) | yes |  | Per month |
| `total_payable` | numeric(15,2) | yes |  | Total with interest |
| `is_active` | boolean |  |  | Off = kept, but not usable |

Standard columns: `created_by`, `created_at`, `updated_at`

Indexes: `(business_id, product_uuid)` · unique `(plan_code, business_id)`

#### installment_contracts

A product sold in installments. The conditions are copied, so later changes of the plan do not matter.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `contract_code` | varchar(30) | yes |  | Readable number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `sale_uuid` | uuid | yes | → [sales](#sales), deleted with it | The bill |
| `customer_uuid` | uuid |  | → [customers](#customers), emptied when it is deleted | The customer |
| `plan_uuid` | uuid |  | → [installment_plans](#installment_plans), emptied when it is deleted | The plan |
| `product_uuid` | uuid |  | → [products](#products), emptied when it is deleted | The product |
| `stock_uuid` | uuid |  | ⇢ [current_stocks](#current_stocks) | The stock batch |
| `selling_price` | numeric(15,2) | yes |  | Selling price per unit |
| `down_payment` | numeric(15,2) | yes |  | Paid at once |
| `remaining_balance` | numeric(15,2) | yes |  | Price less down payment |
| `period_months` | integer | yes |  | Number of months |
| `interest_rate` | numeric(6,4) | yes |  | Interest per year in percent |
| `monthly_payment` | numeric(15,2) | yes |  | Per month |
| `total_payable` | numeric(15,2) | yes |  | Total with interest |
| `paid_installments` | integer |  |  | Months paid so far |
| `status` | enum |  |  | Present state: `active`, `completed`, `defaulted`, `cancelled` |
| `started_at` | timestamptz | yes |  | Start |

Standard columns: `created_by`, `created_at`, `updated_at`

Indexes: unique `(business_id, contract_code)` · `(business_id, status)` · `(customer_uuid)` · `(sale_uuid)`

#### installment_payments

The monthly payments of a contract, all created at the start.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `contract_uuid` | uuid | yes | → [installment_contracts](#installment_contracts), deleted with it | The contract |
| `payment_number` | integer | yes |  | 1, 2, 3… |
| `due_date` | date | yes |  | Pay by |
| `amount` | numeric(15,2) | yes |  | Amount of money |
| `status` | enum |  |  | Present state: `pending`, `paid`, `overdue` |
| `paid_at` | timestamptz |  |  | When it was paid in full |
| `paid_amount` | numeric(15,2) |  |  | Paid so far, without interest and tax |
| `payment_method` | varchar(20) |  |  | Way of paying |
| `transaction_ref` | varchar(60) |  |  | Reference |
| `arrears_interest` | numeric(15,2) | yes |  | Interest for paying late, up to `interest_upto` |
| `arrears_interest_paid` | numeric(15,2) | yes |  | Paid of it |
| `arrears_tax` | numeric(15,2) | yes |  | Special tax on that interest |
| `arrears_tax_paid` | numeric(15,2) | yes |  | Paid of it |
| `interest_upto` | date |  |  | Interest is worked out up to this day |

Standard columns: `created_by`, `created_at`, `updated_at`

Indexes: unique `(contract_uuid, payment_number)` · `(status, due_date)`

#### installment_receipts

One receipt for each amount a customer paid on a contract.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `receipt_code` | varchar(30) | yes |  | Receipt number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `contract_uuid` | uuid | yes |  | The contract |
| `amount` | numeric(15,2) | yes |  | Amount of money |
| `principal_amount` | numeric(15,2) | yes |  | Part for instalments |
| `interest_amount` | numeric(15,2) | yes |  | Part for arrears interest |
| `tax_amount` | numeric(15,2) | yes |  | Part for special tax |
| `advance_amount` | numeric(15,2) | yes |  | Part for coming months |
| `balance_after` | numeric(15,2) | yes |  | Still to pay afterwards |
| `payment_method` | varchar(20) | yes |  | Way of paying |
| `bank_uuid` | uuid |  |  | The bank account |
| `transaction_ref` | varchar(60) |  |  | Number of the cash or bank entry |
| `lines` | jsonb | yes |  | How the amount was divided |
| `received_at` | timestamptz | yes |  | When |

Standard columns: `created_by`, `created_at`, `updated_at`

Indexes: unique `(business_id, receipt_code)` · `(contract_uuid)`

## Money

**Payable** = the business owes, **receivable** = somebody owes the business. `bank_transactions` and `cash_transactions` are diaries: lines are added, not changed.

```mermaid
erDiagram
  banks {
    uuid uuid PK
    varchar bank_code
    varchar branch_code
    enum account_type
  }
  banks ||--o{ bank_transactions : "bank_uuid"
  sales |o..o{ bank_transactions : "reference_uuid"
  purchases |o..o{ bank_transactions : "reference_uuid"
  credit_payments |o..o{ bank_transactions : "reference_uuid"
  cheques |o..o{ bank_transactions : "reference_uuid"
  sales_returns |o..o{ bank_transactions : "reference_uuid"
  installment_payments |o..o{ bank_transactions : "reference_uuid"
  bank_transactions {
    uuid uuid PK
    varchar transaction_code
    uuid bank_uuid FK
    enum transaction_type
    numeric amount
    varchar reference_type
    uuid reference_uuid
  }
  customers |o..o{ cash_transactions : "connected_party_uuid"
  suppliers |o..o{ cash_transactions : "connected_party_uuid"
  cash_transactions {
    uuid uuid PK
    varchar transaction_code
    enum transaction_type
    numeric amount
    enum connected_party_type
    uuid connected_party_uuid
  }
  banks ||--o{ cheques : "bank_uuid"
  cheques {
    uuid uuid PK
    varchar cheque_no
    uuid bank_uuid FK
    numeric amount
    enum status
    varchar transaction_type
  }
  customers |o..o{ credits : "connected_party_uuid"
  suppliers |o..o{ credits : "connected_party_uuid"
  credits {
    uuid uuid PK
    varchar credit_code
    enum credit_type
    numeric amount
    enum connected_party_type
    uuid connected_party_uuid
    varchar status
  }
  credits ||--o{ credit_payments : "credit_uuid"
  credit_payments {
    uuid uuid PK
    varchar payment_code
    uuid credit_uuid FK
    numeric amount
  }
```

#### banks

Bank accounts of the business.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `bank_code` | varchar(30) | yes |  | Readable number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `account_number` | varchar(50) | yes |  | Account number |
| `account_holder_name` | varchar(150) | yes |  | Name on the account |
| `bank_name` | varchar(100) | yes |  | Name of the bank |
| `branch_name` | varchar(100) |  |  | Bank branch |
| `branch_code` | varchar(30) |  |  | Code of the bank branch |
| `account_type` | enum | yes |  | Kind of account: `savings`, `current`, `corporate`, `other` |
| `current_balance` | numeric(15,2) |  |  | Balance now |
| `is_cheque_enabled` | boolean |  |  | Can be used for cheques |
| `is_card_enabled` | boolean |  |  | Can be used for cards |
| `is_active` | boolean |  |  | Off = kept, but not usable |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: unique `(business_id, bank_code)`

#### bank_transactions

Money in (`credit`) or out (`debit`) of a bank account.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `transaction_code` | varchar(30) | yes |  | Readable number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `bank_uuid` | uuid | yes | → [banks](#banks), deleted with it | The bank account |
| `transaction_type` | enum | yes |  | In or out: `credit`, `debit` |
| `amount` | numeric(15,2) | yes |  | Amount of money |
| `reference_type` | varchar(30) |  |  | What `reference_uuid` points to |
| `reference_uuid` | uuid |  | ⇢ [sales](#sales) for `sale`<br>⇢ [purchases](#purchases) for `purchase`<br>⇢ [credit_payments](#credit_payments) for `credit_payment`<br>⇢ [cheques](#cheques) for `cheque_cleared`<br>⇢ [sales_returns](#sales_returns) for `sales_return`<br>⇢ [installment_payments](#installment_payments) for `installment_payment` | The record behind it, see type |
| `reason` | varchar(255) |  |  | Why, in words |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(bank_uuid)` · `(branch_id, (((created_at AT TIME ZONE 'UTC'))))` · `(business_id, created_at DESC)` · unique `(business_id, transaction_code)` · `(reference_uuid)`

#### cash_transactions

Cash in or out, including expenses paid in cash.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `transaction_code` | varchar(30) | yes |  | Readable number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `transaction_type` | enum | yes |  | In or out: `in`, `out` |
| `amount` | numeric(15,2) | yes |  | Amount of money |
| `connected_party_type` | enum |  |  | What `connected_party_uuid` points to: `supplier`, `customer`, `employee`, `other` |
| `connected_party_uuid` | uuid |  | ⇢ [customers](#customers) for `customer`<br>⇢ [suppliers](#suppliers) for `supplier` | Customer or supplier, see type |
| `reason` | varchar(255) | yes |  | Why, in words |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(branch_id, (((created_at AT TIME ZONE 'UTC'))))` · `(business_id, created_at DESC)` · unique `(business_id, transaction_code)`

#### cheques

Cheques received (`in`) and given (`out`).

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `cheque_no` | varchar(30) | yes |  | Cheque number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `bank_uuid` | uuid | yes | → [banks](#banks), blocks deleting | The bank account |
| `issued_date` | date | yes |  | Date on the cheque |
| `due_date` | date |  |  | Pay by |
| `amount` | numeric(15,2) | yes |  | Amount of money |
| `status` | enum |  |  | Present state: `issued`, `cleared`, `bounced`, `cancelled` |
| `transaction_type` | varchar(30) |  |  | `in` or `out` |
| `reason` | varchar(255) |  |  | Why, in words |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

#### credits

Money still to be paid, by or to the business.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `credit_code` | varchar(30) | yes |  | Readable number |
| `business_id` | uuid | yes | ⇢ [business](core-system.md#business) | Business it belongs to |
| `branch_id` | uuid |  | ⇢ [branches](core-system.md#branches) | Branch it belongs to |
| `credit_type` | enum | yes |  | Who owes: `payable`, `receivable` |
| `amount` | numeric(15,2) | yes |  | Amount of money |
| `connected_party_type` | enum | yes |  | What `connected_party_uuid` points to: `supplier`, `customer`, `other` |
| `connected_party_uuid` | uuid | yes | ⇢ [customers](#customers) for `customer`<br>⇢ [suppliers](#suppliers) for `supplier` | Customer or supplier, see type |
| `status` | varchar(20) |  |  | `active`, `partially_paid` or `settled` |
| `start_date` | date | yes |  | First day |
| `due_date` | date | yes |  | Pay by |

Standard columns: `created_by`, `updated_by`, `deleted_by`, `created_at`, `updated_at`, `deleted_at`

Indexes: `(business_id, created_at DESC)` · unique `(business_id, credit_code)`

#### credit_payments

Payments on a credit. The open amount is the credit less its payments.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `uuid` | uuid | yes | **PK** | Unique id |
| `payment_code` | varchar(30) | yes |  | Readable number |
| `credit_uuid` | uuid | yes | → [credits](#credits), deleted with it | The credit |
| `amount` | numeric(15,2) | yes |  | Amount of money |
| `paid_by` | uuid |  | ⇢ [users](core-system.md#users) | Who paid |
| `received_by` | uuid | yes | ⇢ [users](core-system.md#users) | User who took the money |
| `paid_at` | timestamptz |  |  | When |

Standard columns: `deleted_by`

Indexes: `(credit_uuid)` · unique `(credit_uuid, payment_code)`

## Numbers

```mermaid
erDiagram
  number_counters {
    uuid business_id PK
    varchar prefix PK
  }
```

#### number_counters

The last number given out, per business and kind of record. Makes `SAL-0001`, `SAL-0002` and so on.

| Column | Type | Required | Key / link | Meaning |
|---|---|---|---|---|
| `business_id` | uuid | yes | **PK**<br>⇢ [business](core-system.md#business) | Business it belongs to |
| `prefix` | varchar(10) | yes | **PK** | Kind of record, such as `SAL` or `PO` |
| `last_number` | bigint | yes |  | Last number; there is no highest one |
