export interface PurchaseItem {
  uuid?: string;
  purchase_item_code?: string | null;
  purchase_uuid?: string;
  stock_uuid: string; // maps to product.uuid
  quantity: number;
  purchase_price: number;
  selling_price: number;
  min_price?: number;
  last_price?: number;
  discount_per_item?: number;
  expiry_date?: string | null;
  product?: {
    uuid: string;
    name: string;
    sku?: string;
    barcode?: string;
    unit?: string;
    isExpiryEnabled?: boolean;
    isWarrantyEnabled?: boolean;
  };
}

export interface PurchaseSupplier {
  uuid: string;
  name: string;
  phone?: string;
  email?: string;
}

export interface Purchase {
  uuid: string;
  purchase_no: string;
  business_id: string;
  branch_id: string;
  supplier_uuid: string;
  supplier?: PurchaseSupplier;
  total_amount: number;
  total_discount: number;
  gross_amount: number;
  status: 'draft' | 'ordered' | 'received' | 'cancelled' | 'returned' | 'partially_returned';
  purchased_at: string;
  created_by?: string;
  items?: PurchaseItem[];
  createdAt?: string;
  created_at?: string;
}

export interface CreatePurchaseItemPayload {
  stock_uuid: string;
  quantity: number;
  purchase_price: number;
  selling_price: number;
  min_price?: number;
  discount_per_item?: number;
  expiry_date?: string | null;
}

export interface CreatePurchasePayload {
  supplier_uuid: string;
  total_discount?: number;
  purchased_at?: string;
  status?: 'draft' | 'ordered';
  items: CreatePurchaseItemPayload[];
}

/** Unified payload for the atomic complete endpoint (receive + pay) */
export interface CompletePurchasePayload {
  payment_type: 'cash' | 'bank' | 'credit' | 'cheque';
  amount: number;
  bank_uuid?: string;
  due_date?: string;
  cheque_no?: string;
  issued_date?: string;
  reason?: string;
  reference_no?: string;
  /** credit bill: paid to the supplier now */
  paid_now?: number;
  paid_now_method?: 'cash' | 'bank';
}

// Payment payloads (legacy — kept for direct finance endpoints)
export type PaymentMode = 'cash' | 'credit' | 'cheque' | 'bank';

export interface CashPaymentPayload {
  transaction_type: 'out';
  amount: number;
  connected_party_type: 'supplier';
  connected_party_uuid: string;
  reason: string;
}

export interface BankPaymentPayload {
  bank_uuid: string;
  transaction_type: 'debit';
  amount: number;
  reference_type: 'purchase';
  reference_uuid: string;
  reason: string;
}

export interface CreditPaymentPayload {
  credit_type: 'payable';
  amount: number;
  connected_party_type: 'supplier';
  connected_party_uuid: string;
  start_date: string;
  due_date: string;
}

export interface ChequePaymentPayload {
  cheque_no: string;
  bank_uuid: string;
  issued_date: string;
  due_date?: string | null;
  amount: number;
  transaction_type: 'out';
  reason?: string;
}

export interface PurchaseMeta {
  total: number;
  page: number;
  limit: number;
}

export interface PurchaseListResponse {
  purchases: Purchase[];
  summary?: { total: number; draft: number; ordered: number; received: number; total_spend: number };
  meta: PurchaseMeta;
}
