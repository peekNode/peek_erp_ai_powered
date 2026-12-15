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
  paid_amount?: number;
}
