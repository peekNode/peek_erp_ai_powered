import { Customer } from './crm.types';

export type SaleStatus = 'draft' | 'completed' | 'cancelled' | 'returned' | 'partially_returned';
export type CheckoutStatus = 'pending' | 'checked_out';
export type SalePaymentMethod = 'cash' | 'bank' | 'credit' | 'cheque';

export interface SaleProduct {
  uuid: string;
  name: string;
  sku?: string | null;
  barcode?: string | null;
  unit?: string | null;
  is_expiry_enabled?: boolean;
  is_warranty_enabled?: boolean;
  is_installment_enabled?: boolean;
}

export interface SaleItem {
  uuid?: string;
  sales_item_code?: string | null;
  sales_uuid?: string;
  stock_uuid: string;
  product_uuid?: string | null;
  quantity: number;
  selling_price: number;
  discount_per_unit: number;
  product?: SaleProduct | null;
  stock?: { product?: SaleProduct | null } | null; // fallback path for older records
}

export interface NonStockSaleItem {
  uuid: string;
  sales_uuid: string;
  name: string;
  unit?: string | null;
  quantity: number;
  cost_per_unit: number;
  selling_price: number;
  discount_per_unit: number;
  created_at?: string;
}

export interface Sale {
  uuid: string;
  sales_no: string;
  business_id: string;
  branch_id: string;
  customer_uuid?: string | null;
  payment_method?: SalePaymentMethod | null;
  total_amount: number;
  /** credit bill: what was paid at the counter */
  paid_now?: number | string | null;
  total_discount: number;
  gross_amount: number;
  status: SaleStatus;
  checkout_status?: CheckoutStatus;
  checkout_by?: string | null;
  checkout_at?: string | null;
  sold_at: string;
  created_by?: string | null;
  customer?: Customer | null;
  items?: SaleItem[];
  nonStockItems?: NonStockSaleItem[];
  createdAt?: string;
}

// ── Search Result (from /inventory/current) ───────────────────────────────────
export interface StockSearchResult {
  uuid: string; // CurrentStock.uuid (→ stock_uuid in SaleItem)
  product_uuid: string;
  available_quantity: number;
  selling_price: number;
  min_price: number;
  purchase_price: number;
  expiry_date?: string | null;
  product: SaleProduct & { price_code?: string };
}

// ── Payloads ──────────────────────────────────────────────────────────────────

export interface CreateSaleItemPayload {
  stock_uuid: string;
  product_uuid?: string | null;
  quantity: number;
  selling_price: number;
  discount_per_unit?: number;
  use_installment?: boolean;
  installment?: {
    plan_uuid?: string | null;
    full_selling_price: number;
    down_payment: number;
    period_months: number;
    interest_rate: number;
    monthly_payment: number;
  } | null;
}

export interface CreateNonStockSaleItemPayload {
  name: string;
  unit?: string | null;
  quantity: number;
  cost_per_unit: number;
  selling_price: number;
  discount_per_unit?: number;
}

export interface CreateSalePayload {
  sales_no?: string;
  customer_uuid?: string | null;
  payment_method: SalePaymentMethod;
  bank_uuid?: string | null;
  due_date?: string | null;
  cheque_no?: string | null;
  issued_date?: string | null;
  cheque_due_date?: string | null;
  redeemed_points?: number;
  quotation_uuid?: string;
  sold_at?: string;
  items: CreateSaleItemPayload[];
  non_stock_items?: CreateNonStockSaleItemPayload[];
  paid_now?: number;
  paid_now_method?: 'cash' | 'bank';
}

export interface SaveDraftPayload {
  sales_no?: string;
  customer_uuid?: string | null;
  sold_at?: string;
  items: CreateSaleItemPayload[];
  non_stock_items?: CreateNonStockSaleItemPayload[];
}

export interface CompleteDraftPayload {
  payment_method: SalePaymentMethod;
  bank_uuid?: string | null;
  due_date?: string | null;
  cheque_no?: string | null;
  issued_date?: string | null;
  cheque_due_date?: string | null;
  paid_now?: number;
  paid_now_method?: 'cash' | 'bank';
}

export interface SaleMeta {
  total: number;
  page: number;
  limit: number;
}

export interface SaleListResponse {
  sales: Sale[];
  meta: SaleMeta;
}

// ── Returns ───────────────────────────────────────────────────────────────────

export type ReturnCondition = 'good' | 'damaged' | 'expired' | 'defective';
export type RefundMethod = 'cash' | 'bank' | 'credit_note';

export interface CreateReturnItemPayload {
  stock_uuid: string;
  quantity: number;
  return_reason: string;
  condition_status: ReturnCondition;
}

export interface CreateNonStockReturnItemPayload {
  non_stock_sale_item_uuid: string;
  quantity: number;
  return_reason: string;
  condition_status: ReturnCondition;
}

export interface CreateReturnPayload {
  refund_method: RefundMethod;
  bank_uuid?: string | null;
  notes?: string | null;
  items: CreateReturnItemPayload[];
  non_stock_items?: CreateNonStockReturnItemPayload[];
}

// ── Cart (frontend state only) ─────────────────────────────────────────────────
export interface CartItem {
  kind?: 'stock';
  stock_uuid: string;
  product_uuid: string;
  product_name: string;
  product_sku?: string | null;
  product_unit?: string | null;
  selling_price: number;
  /** the batch's normal selling price, before the cashier changed it (for the discount limit) */
  list_price?: number;
  min_price: number;
  purchase_price: number;
  expiry_date?: string | null;
  available_quantity: number;
  quantity: number;
  discount_per_unit: number;
  is_installment_enabled?: boolean;
  use_installment?: boolean;
  installment?: import('./installment.types').CartItemInstallment | null;
}

export interface NonStockCartItem {
  kind: 'non_stock';
  temp_id: string;
  name: string;
  unit?: string | null;
  quantity: number;
  cost_per_unit: number;
  selling_price: number;
  discount_per_unit: number;
}

export type AnyCartItem = CartItem | NonStockCartItem;

/** A product that customers often buy with one that is on the bill. */
export interface SaleSuggestion extends StockSearchResult {
  because_product_uuid: string;
  /** Of 100 buyers of that product, how many also took this one. */
  share_pct: number;
}
