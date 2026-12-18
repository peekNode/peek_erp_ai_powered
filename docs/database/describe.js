'use strict';

/**
 * The hand-written part of the database documentation: what tables and columns are for, and
 * links that the database does not enforce. Everything else is read from the live database
 * by generate.js, which stops when a table is missing here.
 *
 * Table entry: [description, 'column: meaning; column: meaning']
 */

/** Meanings that are the same in every table. */
const COMMON = {
  uuid: 'Unique id', id: 'Unique id', name: 'Name', description: 'Free text', business_id: 'Business it belongs to', business_uuid: 'Business it belongs to',
  branch_id: 'Branch it belongs to', branch_uuid: 'Branch it belongs to', user_id: 'The user', user_uuid: 'The user', product_uuid: 'The product', product_id: 'The product',
  customer_uuid: 'The customer', customer_id: 'The customer', supplier_uuid: 'The supplier', supplier_id: 'The supplier', bank_uuid: 'The bank account',
  status: 'Present state', is_active: 'Off = kept, but not usable', phone: 'Phone number', email: 'Email address', address: 'Postal address', amount: 'Amount of money',
  quantity: 'How many units', reason: 'Why, in words', version: 'Goes up with every change', metadata: 'Extra details', website: 'Web address',
  address_line_1: 'Address', address_line_2: 'Address, second line', city: 'City', state: 'Province or state', country: 'Country', postal_code: 'Postal code',
  value: 'The value, stored as text', error: 'Error message of the last attempt', attempt_count: 'How often sending was tried', last_attempt_at: 'Last attempt',
  next_retry_at: 'When it is tried again', delivered_at: 'When it arrived', event_id: 'The event that caused it', provider_message_id: 'Number given by the sending service',
  purchase_price: 'Cost per unit', selling_price: 'Selling price per unit', min_price: 'Lowest price allowed', last_price: 'Last price, for reference only', expiry_date: 'Best before',
  condition_status: 'Condition of the returned goods', approval_status: 'Decision on the return', due_date: 'Pay by', expires_at: 'Valid until', role_uuid: 'The role',
  stock_uuid: 'The stock batch', created_by: 'User who created it', approved_by: 'User who approved it', approved_at: 'When it was approved',
  permission_uuid: 'The permission', group_uuid: 'The permission group', is_deleted: 'Deleted, but kept', conversation_id: 'The conversation',
  connected_party_type: 'What `connected_party_uuid` points to', connected_party_uuid: 'Customer or supplier, see type', reference_type: 'What `reference_uuid` points to',
  reference_uuid: 'The record behind it, see type', setting_id: 'The setting', setting_uuid: 'The setting', notification_id: 'Readable number',
  account_holder_name: 'Name on the account', bank_name: 'Name of the bank', brand: 'Card brand', start_date: 'First day', end_date: 'Last day',
};

const CORE_SYSTEM = {
  file: 'core-system.md', db: 'peek_erp_core_system', title: 'Core system database',
  intro: 'Who may use the app and how it is set up: businesses, branches, users, roles, settings and the subscription. Owned by the `core-system` service.',
  areas: [
    { title: 'Businesses, branches and users', text: 'One business has many branches. A user gets a role through `user_roles`, either for one branch or, without a branch, for the whole business.', tables: {
      business: ['A company that uses Peek ERP. Everything else belongs to exactly one business.', 'business_code: Readable number; legal_name: Registered name; registration_number: Company registration; tax_id: Tax number; industry_type: Kind of business; default_currency: Currency of all amounts, e.g. LKR; financial_year_start: First day of the financial year; logo_url: Logo'],
      branches: ['A shop, warehouse or office of a business.', 'branch_code: Readable number; branch_type: Kind of branch; is_head_office: The main branch; timezone: Time zone; latitude: Position; longitude: Position'],
      users: ['A person who can log in. Passwords are in `user_security`.', 'user_code: Readable number; username: Login name; first_name: First name; last_name: Last name; account_type: Kind of account; business_uuid: Business of the user, empty for platform staff'],
      user_security: ['Login secrets and lockout of one user. Never shown in the app.', 'password_hash: Password, hashed; pin_hash: PIN, hashed; password_changed_at: Last change; two_factor_enabled: Second login step is on; two_factor_secret: Secret for the authenticator app, encrypted with `ENCRYPTION_KEY`; two_factor_recovery_codes: Emergency codes; last_failed_login_attempt: Last wrong password; failed_login_count: Wrong passwords in a row; lockout_until: Blocked until; last_login_at: Last login; last_logout_at: Last logout; last_password_changed_at: Last change; password_change_required: Must choose a new password'],
      tokens: ['Login sessions and API keys. Only a hash of the token is stored.', 'token_id: Public part of the token; token: Hash of the token; token_type: Kind of token; name: Name given by the user; scopes: What it may be used for; revoked_at: When it was cancelled; last_used_at: Last use; ip_address: Where it was created; user_agent: Browser or device'],
      branch_customer_display: ['The second screen that shows the customer the bill, one per branch.', 'enabled: Screen is on; branding_image_url: Picture when no bill is open; carousel_interval_ms: Time per promotion picture'],
      branch_customer_promotion: ['Promotion pictures for that screen.', 'image_url: The picture; sort_order: Order on the screen'],
    } },
    { title: 'Roles and permissions', text: 'A permission code reads `LAYER:MODULE:RESOURCE:ACTION`, for example `BACKEND:RETAIL:SALES:CREATE`. The gateway checks it on every request.', tables: {
      roles: ['A set of permissions, such as Owner or Cashier. Without a business it is a standard role for everyone.', 'role_code: Short name; role_type: Kind of role; priority: Rank, a lower number has more authority; business_uuid: Business that made it, empty for standard roles'],
      permissions: ['Everything that can be allowed.', 'permission_code: Full code; module: Part of the app; resource: What it is about; action: What may be done; layer: `BACKEND` (data) or `FRONTEND` (pages)'],
      role_permissions: ['Which permissions a role has.', ''],
      user_roles: ['Which role a user has, and where.', 'branch_uuid: Only for this branch; empty = whole business; assigned_at: Since when; assigned_by: Who gave it; expires_at: Ends on'],
      permission_groups: ['A named bundle of permissions, to give several at once.', ''],
      group_permissions: ['Permissions in a bundle.', ''],
      role_groups: ['Bundles given to a role.', ''],
      roles_hierarchy: ['Which role stands above which.', 'parent_role_uuid: Higher role; child_role_uuid: Lower role'],
    } },
    { title: 'Settings', text: 'The most specific value wins: **user → branch → business → default**.', tables: {
      settings_category: ['Groups of settings, such as Sales or AI Assistant.', ''],
      settings: ['Every setting that exists, with its default.', 'category_uuid: The group; key: Technical name; label: Name on the screen; data_type: Kind of value; default_value: Used when nobody changed it; validation_rules: Allowed values; is_user_level: A user may change it; is_business_level: A business may change it; is_branch_level: A branch may change it; is_secret: Hidden value; is_system: Platform staff only'],
      business_setting: ['Value chosen by a business.', ''],
      branch_setting: ['Value chosen for a branch.', ''],
      user_setting: ['Value chosen by a user.', ''],
      setting_audit_log: ['Every change of a setting. Nothing is overwritten.', 'setting_audit_log_code: Readable number; id: Second id, not a key; scope: Level: user, branch or business; scope_id: That user, branch or business; old_value: Before; new_value: After; changed_by: Who; changed_at: When'],
    } },
    { title: 'Subscription and payments', text: 'What a business pays for using Peek ERP. This is not the money of its shops.', tables: {
      subscription_plan: ['Plans that can be bought.', 'plan_type: Kind of plan; billing_cycle: How often it is paid; price: Price per cycle; trial_days: Free days; grace_period_days: Days the system still works after the end; max_users: Limit, empty for none; max_branches: Limit, empty for none; max_storage_mb: Limit; feature_config: Modules, reports, support and AI tokens that are included; is_public: Offered to businesses'],
      subscription: ['The plan of a business.', 'subscription_plan_uuid: The plan; end_date: Last paid day, empty for no end; metadata: Limits agreed with the business and reminders already sent; next_billing_date: Next payment; cancelled_at: When it was cancelled; cancellation_reason: Why; auto_renew: Continues by itself; trial_ends_at: End of the trial; grace_period_ends_at: End of the extra days; price_at_subscription: Price agreed then; currency_code: Currency; discount_percentage: Discount; tax_percentage: Tax'],
      payment: ['Payments for a subscription. Bank transfers need a check by platform staff.', 'subscription_uuid: The subscription; payment_method: Way of paying; payment_provider: Payment service; provider_transaction_id: Number at that service; payment_status: State of the payment; payment_date: When; failure_reason: Why it failed; refund_amount: Paid back; refunded_at: When it was paid back; invoice_number: Invoice; bank_reference: Reference of the transfer; payer_name: Who paid; receipt_url: Uploaded receipt; review_status: State of the check; reviewed_by: Checked by; reviewed_at: Checked on; review_note: Note of the check'],
      card: ['Saved cards. Only the last four digits and a token of the payment service.', 'card_holder_name: Name on the card; last_four_digits: Last four digits; expiry_month: Expiry; expiry_year: Expiry; provider_token: Stands for the card at the payment service; payment_provider: Payment service; is_default: Used first; billing_address_line1: Billing address; billing_address_line2: Billing address; billing_city: Billing address; billing_state: Billing address; billing_postal_code: Billing address; billing_country: Billing address'],
    } },
    { title: 'Public website', tables: {
      contact_requests: ['People who asked for a demo or for the application on the public page. Only platform staff see them.', 'request_type: `demo` or `application`; business_name: Their business; business_type: Kind of business; branch_count: Number of branches; message: What they wrote; status: `new`, `contacted` or `closed`; note: Note of our staff; handled_by: Who changed it last; handled_at: When'],
    } },
    { title: 'Technical', tables: { SequelizeMeta: ['Which migrations have run. Managed by the migration tool.', 'name: File name of the migration'] } },
  ],
  links: {},
};

const CORE_BUSINESS = {
  file: 'core-business.md', db: 'peek_erp_core_business', schema: 'public', title: 'Business database',
  intro: 'The daily work of the shops: products, stock, sales, purchases, customers and money. Owned by the `core-business` service. Its second part, the [AI tables](ai.md), is in the `ai` schema of the same database.',
  areas: [
    { title: 'Products and stock', text: 'A product has no stock itself. Each delivery makes a **batch** in `current_stocks` with its own cost, price and expiry date. `stock_movements` is the diary: every unit in or out has a line.', tables: {
      products: ['The product list, shared by all branches of a business.', 'product_code: Readable number; category_uuid: Category; sub_category_uuid: Sub-category; brand_uuid: Brand; sku: Own article number; barcode: Barcode; slug: Name for web addresses; unit: Sold per piece, kg, pack…; is_expiry_enabled: Has an expiry date; is_warranty_enabled: Has a warranty; is_installment_enabled: Can be paid in installments; expiry_alert_days: Warn this many days before; low_stock_threshold: Warn at this quantity'],
      categories: ['Product groups.', 'category_code: Readable number'],
      sub_categories: ['Finer groups inside a category.', 'sub_category_code: Readable number; category_uuid: The category'],
      brands: ['Brands.', 'brand_code: Readable number'],
      current_stocks: ['One batch of a product in one branch, with what is left of it. Empty batches stay, because bills point to them.', 'stock_code: Readable number; available_quantity: Units left'],
      stock_movements: ['Every unit that came in or went out, and why. The largest table; lines are never changed.', 'movement_code: Readable number; movement_type: Cause; movement_direction: In or out; remarks: Note'],
      stock_adjustments: ['A correction, write-off or transfer between branches. Stock changes only after approval.', 'adjustment_code: Readable number; adjustment_type: Cause; destination_branch_id: Receiving branch of a transfer; total_loss_amount: Value that was lost; remarks: Note'],
      stock_adjustment_items: ['Products of an adjustment.', 'adjustment_item_code: Readable number; stock_adjustment_uuid: The adjustment; adjustment_type: More or less'],
      daily_analytics: ['Totals per branch and day, worked out in advance so that reports are fast. Can be rebuilt from the other tables.', 'analytics_date: The day; total_sales_amount: Sales; total_orders_count: Bills; total_items_sold: Units sold; average_order_value: Average bill; cash_sales_amount: Paid in cash; card_sales_amount: Paid by card; online_sales_amount: Paid online; credit_sales_amount: Sold on credit; total_expense_amount: Expenses; gross_profit_amount: Sales less cost of the goods; net_profit_amount: Gross profit less expenses; total_customers_count: Customers; new_customers_count: New customers; total_credit_given: New credit; total_credit_collected: Credit paid back; outstanding_credit_amount: Credit still open; calculated_at: When it was worked out'],
    } },
    { title: 'Sales', text: '`total_amount = gross_amount − total_discount`. A return never changes the bill; it makes a record of its own.', tables: {
      sales: ['A bill.', 'sales_no: Bill number; total_amount: To pay; total_discount: Discount; gross_amount: Before discount; payment_method: Way of paying; sold_at: Time of sale; checkout_status: Finished in the checkout queue or still waiting; checkout_by: Who finished it; checkout_at: When it was finished'],
      sales_items: ['Products on a bill. Points to the batch, so the true cost of each sale is known.', 'sales_item_code: Readable number; sales_uuid: The bill; product_uuid: The product, kept here for fast reports; discount_per_unit: Discount per unit; selling_price: Price per unit at that time'],
      non_stock_sale_items: ['Lines for things that are not in the product list, such as a delivery charge.', 'sales_uuid: The bill; unit: Unit; cost_per_unit: Cost; discount_per_unit: Discount per unit'],
      quotations: ['Offers to a customer. They change neither stock nor money until a bill is made from them.', 'quotation_no: Quotation number; customer_name: Name if the customer is not registered; gross_amount: Before discount; total_discount: Discount; total_amount: Offer; valid_until: Last valid day; notes: Terms; with_signature: Printed with the authorised signature; status: `open`, `converted` or `cancelled`; sale_uuid: The bill made from it'],
      quotation_items: ['Lines of a quotation. Names and prices are copied, so a printed quotation never changes.', 'quotation_uuid: The quotation; line_number: Order on the paper; stock_uuid: The stock batch; empty for things that are not in stock; sku: Product code; unit: Unit; discount_per_unit: Discount per unit; cost_per_unit: Cost, only for things that are not in stock'],
      sales_returns: ['Goods brought back by a customer.', 'sales_return_code: Readable number; sales_id: The bill; notes: Note; return_date: When; total_return_amount: Value; refund_method: How the money goes back; refund_status: State of the refund'],
      sales_return_items: ['Products of a return.', 'sales_return_items_code: Readable number; sales_return_id: The return; product_uuid: The product; product_id: Same as `product_uuid`, this one is the enforced link; unit_price: Price per unit; return_reason: Why'],
    } },
    { title: 'Purchases and suppliers', text: '`draft → ordered → received`. Stock is added when an order is received, not when it is placed.', tables: {
      suppliers: ['Companies the goods come from.', 'supplier_code: Readable number'],
      supplier_contacts: ['People at a supplier.', 'contact_code: Readable number; designation: Job title'],
      supplier_contracts: ['Agreements with a supplier.', 'contract_code: Readable number; contact_person_uuid: Contact person; cancel_reason: Why it was cancelled'],
      purchases: ['An order or delivery.', 'purchase_no: Order number; total_amount: To pay; total_discount: Discount; gross_amount: Before discount; purchased_at: When'],
      purchase_items: ['Products of an order, with cost and planned price.', 'purchase_item_code: Readable number; purchase_uuid: The order; stock_uuid: **The product**, not a batch, despite its name; discount_per_item: Discount per unit; price_code: Cost in secret letters, for the price label'],
      purchase_returns: ['Goods sent back to a supplier.', 'purchase_return_id: Readable number; purchase_id: The order; return_date: When; total_return_amount: Value'],
      purchase_return_items: ['Products sent back.', 'purchase_return_item_id: Readable number; purchase_return_id: The return; unit_cost: Cost per unit'],
    } },
    { title: 'Customers and installments', text: 'An installment contract belongs to one bill and is split into monthly payments. The customer may pay any amount: the oldest open month first, in it the special tax, the arrears interest, then the instalment. What is left reduces the next months.', tables: {
      customers: ['Registered customers. A walk-in sale has no customer.', 'customer_code: Readable number; badge: Loyalty level, such as silver or gold'],
      loyalty_points: ['Present points of a customer, one line each.', 'points_balance: Points left; redeemed_points: Points used so far'],
      loyalty_points_history: ['Every point earned or used.', 'history_code: Readable number; loyalty_uuid: The points account; transaction_type: Earned or used; points: How many; processed_by: User who did it; processed_at: When'],
      installment_plans: ['Offer to pay a product in installments.', 'plan_code: Readable number; purchase_item_uuid: The delivery that started the plan; base_selling_price: Price without interest; down_payment: Paid at once; period_months: Number of months; interest_rate: Interest per year in percent; monthly_payment: Per month; total_payable: Total with interest'],
      installment_contracts: ['A product sold in installments. The conditions are copied, so later changes of the plan do not matter.', 'contract_code: Readable number; sale_uuid: The bill; plan_uuid: The plan; down_payment: Paid at once; remaining_balance: Price less down payment; period_months: Number of months; interest_rate: Interest per year in percent; monthly_payment: Per month; total_payable: Total with interest; paid_installments: Months paid so far; started_at: Start'],
      installment_payments: ['The monthly payments of a contract, all created at the start.', 'contract_uuid: The contract; payment_number: 1, 2, 3…; paid_at: When it was paid in full; paid_amount: Paid so far, without interest and tax; payment_method: Way of paying; transaction_ref: Reference; arrears_interest: Interest for paying late, up to `interest_upto`; arrears_interest_paid: Paid of it; arrears_tax: Special tax on that interest; arrears_tax_paid: Paid of it; interest_upto: Interest is worked out up to this day'],
      installment_receipts: ['One receipt for each amount a customer paid on a contract.', 'receipt_code: Receipt number; contract_uuid: The contract; principal_amount: Part for instalments; interest_amount: Part for arrears interest; tax_amount: Part for special tax; advance_amount: Part for coming months; balance_after: Still to pay afterwards; payment_method: Way of paying; transaction_ref: Number of the cash or bank entry; lines: How the amount was divided; received_at: When'],
    } },
    { title: 'Money', text: '**Payable** = the business owes, **receivable** = somebody owes the business. `bank_transactions` and `cash_transactions` are diaries: lines are added, not changed.', tables: {
      banks: ['Bank accounts of the business.', 'bank_code: Readable number; account_number: Account number; branch_name: Bank branch; branch_code: Code of the bank branch; account_type: Kind of account; current_balance: Balance now; is_cheque_enabled: Can be used for cheques; is_card_enabled: Can be used for cards'],
      bank_transactions: ['Money in (`credit`) or out (`debit`) of a bank account.', 'transaction_code: Readable number; transaction_type: In or out'],
      cash_transactions: ['Cash in or out, including expenses paid in cash.', 'transaction_code: Readable number; transaction_type: In or out'],
      cheques: ['Cheques received (`in`) and given (`out`).', 'cheque_no: Cheque number; issued_date: Date on the cheque; transaction_type: `in` or `out`'],
      credits: ['Money still to be paid, by or to the business.', 'credit_code: Readable number; credit_type: Who owes; status: `active`, `partially_paid` or `settled`'],
      credit_payments: ['Payments on a credit. The open amount is the credit less its payments.', 'payment_code: Readable number; credit_uuid: The credit; paid_by: Who paid; received_by: User who took the money; paid_at: When'],
    } },
    { title: 'Numbers', tables: {
      number_counters: ['The last number given out, per business and kind of record. Makes `SAL-0001`, `SAL-0002` and so on.', 'prefix: Kind of record, such as `SAL` or `PO`; last_number: Last number; there is no highest one'],
    } },
  ],
  // column → [table, condition]. Checked against the demo data with no mismatch.
  links: {
    stock_movements: { reference_uuid: [['sales', '`sale`'], ['purchases', '`purchase`'], ['purchase_returns', '`purchase_return`'], ['sales_returns', '`sales_return`'], ['stock_adjustments', '`stock_adjustment`']] },
    bank_transactions: { reference_uuid: [['sales', '`sale`'], ['purchases', '`purchase`'], ['credit_payments', '`credit_payment`'], ['cheques', '`cheque_cleared`'], ['sales_returns', '`sales_return`'], ['installment_payments', '`installment_payment`']] },
    cash_transactions: { connected_party_uuid: [['customers', '`customer`'], ['suppliers', '`supplier`']] },
    credits: { connected_party_uuid: [['customers', '`customer`'], ['suppliers', '`supplier`']] },
    sales_return_items: { stock_uuid: [['current_stocks']], product_uuid: [['products']] },
    stock_adjustment_items: { stock_uuid: [['current_stocks']] },
    installment_contracts: { stock_uuid: [['current_stocks']] },
    installment_plans: { purchase_item_uuid: [['purchase_items']] },
  },
};

const AI = {
  file: 'ai.md', db: 'peek_erp_core_business', schema: 'ai', title: 'AI tables',
  intro: 'Tables of Peek Intelligence: the `ai` schema inside the business database. Every query runs as the role `peek_ai_app`, and **row-level security** only lets it see rows of the business in the login. Conversations can only be read by the person who had them.',
  areas: [
    { title: 'Conversations', text: 'Deleted after 180 days without use (`AI_RETENTION_DAYS`).', tables: {
      conversations: ['A chat of one user.', 'title: First question; context_type: About the business or one branch; branch_id: Selected branch'],
      messages: ['Questions and answers.', 'role: Who wrote it; content: The text; metadata: Tables and charts of the answer; token_usage: Tokens of the answer'],
      feedback: ['Thumbs up or down for an answer, one per person.', 'message_id: The answer; rating: `up` or `down`; comment: Note'],
      tool_executions: ['Which figures were looked up. Secrets and personal data are removed.', 'tool_name: The lookup; arguments: What was asked for; result_summary: Number of rows and the like; status: Result; execution_time_ms: Duration'],
    } },
    { title: 'Drafts and findings', text: 'The AI only writes drafts. A person with the permission approves them.', tables: {
      actions: ['Orders, transfers and write-offs waiting for approval, and what was decided. Never deleted.', 'requested_by: Who asked for it; type: `purchase_order`, `stock_transfer` or `expired_write_off`; branch_ids: Branches involved; payload: The draft; approved_lines: What was approved after corrections; amount: Value; fingerprint: Recognises the same draft; subject: A newer draft with the same subject replaces this one; decided_by: Who decided; decided_at: When; note: Note; result: Record that was created, or the error'],
      recommendations: ['Findings on the Insights tab, from fixed rules.', 'signal_key: Same finding = same key, so it is stored once; category: Area; kind: The rule; priority: How important; evidence: The figures behind it; updated_by: Who closed it'],
      explanations: ['Finished explanations of screens, shared for the day.', 'cache_key: Stands for screen, branches, dates, language and day; text: The explanation'],
    } },
    { title: 'Suggestions at the till', text: 'Worked out once a day from 90 days of bills. No AI model is involved.', tables: {
      product_pairs: ['Products that are bought together more often than by chance.', 'product_id: On the bill; with_product_id: Suggested with it; bills: Bills with both; share: Part of the buyers who took both (0.3 = 30 of 100); lift: Times more than by chance'],
      pair_runs: ['When the pairs of a business were last worked out.', ''],
      suggestion_results: ['What became of a suggestion.', 'sale_id: The bill; added: Added or removed by the cashier; amount: Value on the bill'],
    } },
    { title: 'Service, usage and log', tables: {
      provider_settings: ['The AI service a business chose.', 'provider: The service; model: Own choice of model; secret: API key, encrypted; key_hint: Last characters of the key'],
      usage_logs: ['Tokens and cost of every AI request.', 'provider: The service; model: The model; feature: `chat` or `explain`; status: Result; input_tokens: Tokens sent; cached_input_tokens: Part of them at the lower price; output_tokens: Tokens received; estimated_cost: Cost in US dollars; response_time_ms: Duration'],
      audit_logs: ['Refused requests, approvals, deletions and other important steps. Can only be added to.', 'action: What happened; detail: Details'],
    } },
  ],
  links: {
    usage_logs: { conversation_id: [['conversations']] },
    product_pairs: { product_id: [['public.products']], with_product_id: [['public.products']] },
    suggestion_results: { sale_id: [['public.sales']], product_id: [['public.products']] },
  },
};

const NOTIFICATION = {
  file: 'notification.md', db: 'peek_erp_notification', title: 'Notification database',
  intro: 'Messages to users. Owned by the `notification` service, which gets its work from the other services.',
  areas: [
    { title: 'Events and messages', text: 'Something happens (event), a template gives the text, and one message per person and channel is sent.', tables: {
      notification_templates: ['Texts with placeholders.', 'type: Channel; subject_template: Subject; body_template: Text'],
      notification_events: ['Something that people should know about.', 'event_type: What happened; template_id: The text; actor_id: Who caused it; actor_type: Kind of sender; context: Values for the placeholders; processed_at: When messages were made'],
      push_notifications: ['Messages in the app (the bell).', 'device_token: Receiving device; title: Title; body: Text; data: Extra details, such as a link; provider_id: Number given by the sending service; read_at: When it was read'],
      email_notifications: ['Emails.', 'to_email: Receiver; from_email: Sender; subject: Subject; html_body_name: Name of the layout; text_body: Text; opened_at: When it was opened; clicked_at: When a link was used; bounce_reason: Why it came back'],
      sms_notifications: ['Text messages.', 'phone_number: Receiver; body: Text; segments: Number of parts; cost: Cost'],
    } },
  ],
  links: {},
};

module.exports = { COMMON, DATABASES: [CORE_SYSTEM, CORE_BUSINESS, AI, NOTIFICATION] };
