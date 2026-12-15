import { Customer } from './crm.types';

export type ContractStatus = 'active' | 'completed' | 'defaulted' | 'cancelled';
export type PaymentStatus = 'pending' | 'paid' | 'overdue';

export interface InstallmentPlan {
  uuid: string;
  plan_code: string;
  business_id: string;
  branch_id?: string | null;
  product_uuid: string;
  purchase_item_uuid?: string | null;
  base_selling_price: number;
  down_payment: number;
  period_months: number;
  interest_rate: number;
  monthly_payment: number;
  total_payable: number;
  is_active: boolean;
  created_at: string;
  product?: { uuid: string; name: string; sku?: string; unit?: string } | null;
}

export interface InstallmentPayment {
  uuid: string;
  contract_uuid: string;
  payment_number: number;
  due_date: string;
  amount: number;
  status: PaymentStatus;
  paid_at?: string | null;
  paid_amount?: number | null;
  payment_method?: string | null;
  transaction_ref?: string | null;
  /** Only on instalments that are still open, calculated for today */
  when?: 'arrears' | 'this_month' | 'later';
  overdue_days?: number;
  left?: number;
  interest_due?: number;
  tax_due?: number;
}

/** What the customer owes today. */
export interface ContractDue {
  arrears_count: number;
  overdue_days: number;
  arrears: number;
  interest: number;
  tax: number;
  this_month: number;
  due_now: number;
  total_left: number;
}

/** How one payment is divided over the instalments. */
export interface PaymentLine {
  uuid: string;
  number: number;
  due_date: string;
  when: 'arrears' | 'this_month' | 'later';
  tax: number;
  interest: number;
  principal: number;
  still_open: number;
}

export interface PaymentPreview {
  lines: PaymentLine[];
  principal: number;
  interest: number;
  tax: number;
  advance: number;
  balance_after: number;
}

export interface InstallmentReceipt {
  uuid: string;
  receipt_code: string;
  amount: number;
  principal_amount: number;
  interest_amount: number;
  tax_amount: number;
  advance_amount: number;
  balance_after: number;
  payment_method: string;
  lines: PaymentLine[];
  received_at: string;
}

export interface InstallmentContract {
  uuid: string;
  contract_code: string;
  business_id: string;
  branch_id?: string | null;
  sale_uuid: string;
  customer_uuid?: string | null;
  plan_uuid?: string | null;
  product_uuid?: string | null;
  stock_uuid?: string | null;
  selling_price: number;
  down_payment: number;
  remaining_balance: number;
  period_months: number;
  interest_rate: number;
  monthly_payment: number;
  total_payable: number;
  paid_installments: number;
  status: ContractStatus;
  started_at: string;
  created_at: string;
  customer?: Customer | null;
  product?: { uuid: string; name: string; sku?: string; unit?: string } | null;
  payments?: InstallmentPayment[];
  /** Only for active contracts */
  due?: ContractDue;
  receipts?: InstallmentReceipt[];
  arrears_rules?: { monthlyRate: number; taxRate: number; freeDays: number };
  plan?: { uuid: string; plan_code: string } | null;
}

// ── Cart-side installment info (frontend state only) ──────────────────────────
export interface CartItemInstallment {
  plan_uuid?: string | null;
  full_selling_price: number;
  down_payment: number;
  period_months: number;
  interest_rate: number;
  monthly_payment: number;
  total_payable: number;
}

// ── Payloads ──────────────────────────────────────────────────────────────────

export interface UpsertPlanPayload {
  product_uuid: string;
  purchase_item_uuid?: string | null;
  base_selling_price: number;
  down_payment: number;
  period_months: number;
  interest_rate?: number;
  monthly_payment?: number;
}

export interface CalculatePayload {
  principal: number;
  months: number;
  annual_rate?: number;
  monthly_payment?: number;
}

export interface CalculateResult {
  monthly_payment: number;
  interest_rate: number;
  total_payable: number;
}

export interface RecordPaymentPayload {
  payment_method: 'cash' | 'bank';
  bank_uuid?: string | null;
  paid_amount: number;
}
