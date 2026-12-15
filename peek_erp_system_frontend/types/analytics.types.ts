// ─── Existing types ──────────────────────────────────────────────────────────

export interface AnalyticsDashboardStats {
  totalRevenue: number;
  totalRevenueChange?: number;
  totalSales: number;
  totalSalesChange?: number;
  totalCustomers: number;
  totalCustomersChange?: number;
  lowStockItems: number;
  pendingPurchases: number;
  todaySales: number;
  todayRevenue: number;
  totalBusinesses?: number;
  totalUsers?: number;
  systemRevenue?: number;
}

export interface RevenueDataPoint {
  date: string;
  revenue: number;
  expenses: number;
  profit: number;
}

export interface BranchPerformance {
  branchId: string;
  branchName: string;
  revenue: number;
  sales: number;
  customers: number;
}

export interface TopProduct {
  productId: string;
  name: string;
  sku: string;
  quantitySold: number;
  revenue: number;
}

export interface SalesByCategory {
  categoryName: string;
  amount: number;
  percentage: number;
  color: string;
}

// ─── Sales Analysis ──────────────────────────────────────────────────────────

export interface SalesTrendPoint {
  date: string;
  revenue: number;
  orders: number;
  discounts: number;
  avg_order_value: number;
  unique_customers: number;
}

export interface CategoryBreakdown {
  category: string;
  revenue: number;
  quantity_sold: number;
  order_count: number;
}

export interface TopProductItem {
  product_id: string;
  name: string;
  sku: string;
  category: string;
  quantity_sold: number;
  revenue: number;
  avg_price: number;
}

export interface SlowMover {
  product_id: string;
  name: string;
  sku: string;
  category: string;
  stock_qty: number;
  qty_sold_in_period: number;
  revenue_in_period: number;
  selling_price: number;
}

export interface SalesAnalysisResult {
  trend: SalesTrendPoint[];
  categories: CategoryBreakdown[];
  top_products: TopProductItem[];
  slow_movers: SlowMover[];
  summary: {
    total_revenue: number;
    total_orders: number;
    total_discounts: number;
    avg_order_value: number;
  };
  insights: string[];
}

// ─── Inventory Analysis ──────────────────────────────────────────────────────

export type StockStatus = 'out_of_stock' | 'low_stock' | 'optimal' | 'overstock';

export interface StockLevelItem {
  product_id: string;
  name: string;
  sku: string;
  category: string;
  available_quantity: number;
  low_stock_threshold: number;
  purchase_price: number;
  selling_price: number;
  expiry_date: string | null;
  stock_status: StockStatus;
}

export interface StockSummary {
  total_products: number;
  out_of_stock: number;
  low_stock: number;
  optimal: number;
  overstock: number;
  total_inventory_value: number;
}

export interface DeadStockItem {
  product_id: string;
  name: string;
  sku: string;
  category: string;
  available_quantity: number;
  locked_value: number;
  last_sold_at: string | null;
}

export interface ExpiryAlert {
  product_id: string;
  name: string;
  sku: string;
  category: string;
  available_quantity: number;
  expiry_date: string;
  days_to_expiry: number;
  at_risk_value: number;
}

export interface TurnoverItem {
  category: string;
  units_sold: number;
  cogs: number;
  turnover_rate: number;
}

export interface InventoryAnalysisResult {
  stock_levels: StockLevelItem[];
  summary: StockSummary;
  dead_stock: DeadStockItem[];
  expiry_alerts: ExpiryAlert[];
  turnover: TurnoverItem[];
  insights: string[];
}

// ─── Customer Analysis ───────────────────────────────────────────────────────

export interface CustomerSegmentPoint {
  week: string;
  unique_customers: number;
  new_customers: number;
  returning_customers: number;
}

export interface PeakHourPoint {
  day_of_week: number;
  hour: number;
  transaction_count: number;
  revenue: number;
  avg_transaction: number;
}

export interface CustomerSummary {
  total_customers: number;
  new_customers: number;
  avg_basket_value: number;
  revenue_per_customer: number;
  total_transactions: number;
}

export interface TopCustomer {
  customer_id: string;
  name: string;
  phone: string;
  visit_count: number;
  total_spend: number;
  avg_basket: number;
}

export interface CustomerAnalysisResult {
  segmentation: CustomerSegmentPoint[];
  peak_hours: PeakHourPoint[];
  summary: CustomerSummary;
  top_customers: TopCustomer[];
  insights: string[];
}

// ─── Profit & Margin Analysis ────────────────────────────────────────────────

export interface ProfitByCategory {
  category: string;
  revenue: number;
  cogs: number;
  gross_profit: number;
  margin_pct: number;
}

export interface ProfitByProduct {
  product_id: string;
  name: string;
  sku: string;
  category: string;
  revenue: number;
  cogs: number;
  gross_profit: number;
  margin_pct: number;
  qty_sold: number;
}

export interface RevenueProfitPoint {
  date: string;
  revenue: number;
  cogs: number;
  gross_profit: number;
}

export interface ProfitAnalysisResult {
  by_category: ProfitByCategory[];
  by_product: ProfitByProduct[];
  revenue_trend: RevenueProfitPoint[];
  insights: string[];
}

// ─── Supplier Analysis ───────────────────────────────────────────────────────

export interface SupplierItem {
  supplier_id: string;
  name: string;
  status: string;
  order_count: number;
  total_purchased: number;
  avg_order_value: number;
  total_discount: number;
}

export interface PurchaseTrendPoint {
  date: string;
  total_cost: number;
  order_count: number;
  total_discount: number;
}

export interface SupplierAnalysisResult {
  suppliers: SupplierItem[];
  trend: PurchaseTrendPoint[];
  insights: string[];
}

// ─── Basket Analysis ────────────────────────────────────────────────────────

export interface ProductPair {
  product_1: string;
  product_2: string;
  product_1_id: string;
  product_2_id: string;
  /** Bills with both products */
  frequency: number;
  support_pct: number;
  /** Of 100 buyers of product_1, how many also took product_2 */
  share_pct: number;
  /** How many times more often than by chance */
  lift: number;
  margin_1_pct: number | null;
  margin_2_pct: number | null;
}

export interface CategoryPair {
  category_1: string;
  category_2: string;
  frequency: number;
}

export interface BasketAnalysisResult {
  product_pairs: ProductPair[];
  category_pairs: CategoryPair[];
  /** Products added from the suggestion box on the bill */
  till_suggestions: { added: number; removed: number; bills: number; amount: number };
  insights: string[];
}

// ─── Transaction Analysis ────────────────────────────────────────────────────

export interface TransactionSummary {
  total_transactions: number;
  avg_transaction_value: number;
  max_transaction: number;
  min_transaction: number;
  total_revenue: number;
  total_discounts: number;
  avg_items_per_tx: number;
}

export interface PaymentMethodItem {
  method: string;
  count: number;
  revenue: number;
  pct: number;
}

export interface TransactionTrendPoint {
  date: string;
  transactions: number;
  revenue: number;
  avg_items: number;
}

export interface TransactionAnalysisResult {
  summary: TransactionSummary;
  payment_methods: PaymentMethodItem[];
  trend: TransactionTrendPoint[];
  insights: string[];
}

// ─── Discount / Promotion Analysis ──────────────────────────────────────────

export interface DiscountSummary {
  total_transactions: number;
  discounted_count: number;
  gross_revenue: number;
  net_revenue: number;
  total_discounts: number;
  discount_rate_pct: number;
  avg_discount_per_tx: number;
}

export interface DiscountTrendPoint {
  date: string;
  total_transactions: number;
  discounted_transactions: number;
  revenue: number;
  total_discounts: number;
  avg_discount: number;
}

export interface DiscountAnalysisResult {
  summary: DiscountSummary;
  trend: DiscountTrendPoint[];
  insights: string[];
}

// ─── Demand Forecast ─────────────────────────────────────────────────────────

export interface ForecastPoint {
  date: string;
  projected_qty: number;
  lower_bound: number;
  upper_bound: number;
}

export interface ForecastProduct {
  product_id: string;
  product_name: string;
  category: string;
  avg_daily_qty: number;
  days_with_sales: number;
  forecast_points: ForecastPoint[];
  suggested_stock: number;
}

export interface DemandHistoryPoint {
  date: string;
  product_id: string;
  product_name: string;
  quantity_sold: number;
}

export interface DemandForecastResult {
  history: DemandHistoryPoint[];
  forecast: ForecastProduct[];
  insights: string[];
}

// ─── Time Analysis ────────────────────────────────────────────────────────────

export interface HourlyPoint {
  hour: number;
  transactions: number;
  revenue: number;
  avg_value: number;
}

export interface SeasonalPoint {
  month: string;
  month_num: number;
  month_label: string;
  transactions: number;
  revenue: number;
  avg_transaction: number;
}

export interface TimeAnalysisResult {
  by_hour: HourlyPoint[];
  seasonal: SeasonalPoint[];
  daily_trend: { date: string; revenue: number; orders: number }[];
  insights: string[];
}

// ─── Pricing Analysis ────────────────────────────────────────────────────────

export interface PricingProduct {
  product_id: string;
  name: string;
  category: string;
  avg_selling_price: number;
  avg_purchase_price: number;
  units_sold: number;
  revenue: number;
  markup_pct: number;
}

export interface PricingAnalysisResult {
  products: PricingProduct[];
  insights: string[];
}

// ─── Shared ─────────────────────────────────────────────────────────────────

export type AnalyticsPeriod = 'week' | 'month' | 'quarter' | 'year' | 'custom';

export interface AnalyticsFilters {
  period: AnalyticsPeriod;
  startDate: string;
  endDate: string;
  branchId?: string;
  groupBy: 'day' | 'week' | 'month';
}
