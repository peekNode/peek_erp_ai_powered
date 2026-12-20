// Bank account (from GET /finance/banks)
export interface BankAccount {
  uuid: string;
  bank_code: string;
  business_id: string;
  branch_id?: string | null;
  account_number: string;
  account_holder_name: string;
  bank_name: string;
  branch_name?: string | null;
  branch_code?: string | null;
  account_type: 'savings' | 'current' | 'corporate' | 'other';
  current_balance: number;
  is_cheque_enabled: boolean;
  is_card_enabled: boolean;
  is_active: boolean;
  created_by?: string | null;
  createdAt?: string;
  created_at?: string;
}

// Bank Transaction (from GET /finance/transactions/bank)
export interface BankTransaction {
  uuid: string;
  bank_uuid: string;
  transaction_code: string;
  transaction_type: 'credit' | 'debit';
  amount: number;
  reference_type?: string | null;
  reference_uuid?: string | null;
  reason?: string | null;
  business_id: string;
  bank?: { uuid: string; bank_name: string; account_number: string } | null;
  createdAt?: string;
  created_at?: string;
}

// Cash Transaction (from GET /finance/transactions/cash)
export interface CashTransaction {
  uuid: string;
  transaction_code: string;
  business_id: string;
  branch_id?: string | null;
  transaction_type: 'in' | 'out';
  amount: number;
  connected_party_type?: 'supplier' | 'customer' | 'employee' | 'other' | null;
  connected_party_uuid?: string | null;
  reason: string;
  createdAt?: string;
  created_at?: string;
}

// Credit payment record
export interface CreditPaymentRecord {
  uuid: string;
  payment_code: string;
  credit_uuid: string;
  amount: number;
  paid_by?: string | null;
  received_by: string;
  paid_at: string;
  /** cash | bank, and the note entered with the payment (empty on older payments) */
  payment_method?: 'cash' | 'bank' | null;
  remarks?: string | null;
}

// Credit (from GET /finance/credits)
export interface Credit {
  uuid: string;
  credit_code: string;
  business_id: string;
  branch_id?: string | null;
  credit_type: 'payable' | 'receivable';
  amount: number;
  connected_party_type: 'supplier' | 'customer' | 'other';
  connected_party_uuid: string;
  /** the customer's or supplier's name and phone, sent with the list */
  party_name?: string | null;
  party_phone?: string | null;
  start_date: string;
  due_date: string;
  status: 'active' | 'partially_paid' | 'settled';
  payments?: CreditPaymentRecord[];
  createdAt?: string;
  created_at?: string;
}

// Cheque (from GET /finance/cheques)
export interface Cheque {
  uuid: string;
  cheque_no: string;
  business_id: string;
  branch_id?: string | null;
  bank_uuid: string;
  bank?: { uuid: string; bank_name: string; account_number: string } | null;
  issued_date: string;
  due_date?: string | null;
  amount: number;
  transaction_type: 'in' | 'out';
  status: 'issued' | 'cleared' | 'bounced' | 'cancelled';
  reason?: string | null;
  createdAt?: string;
  created_at?: string;
}

// Finance overview (from GET /finance/transactions/overview)
export interface FinanceOverview {
  total_cash_in: number;
  total_cash_out: number;
  total_bank_balance: number;
  total_cash_balance: number;
  active_credits: { count: number; total_amount: number };
  overdue_credits: { count: number; total_amount: number };
  pending_cheques: { count: number; total_amount: number };
  recent_cash: CashTransaction[];
  recent_bank: BankTransaction[];
}

// Paginated list wrappers
export interface BankListResponse {
  banks: BankAccount[];
  meta: { total: number; page: number; limit: number };
}

export interface BankTxListResponse {
  transactions: BankTransaction[];
  meta: { total: number; page: number; limit: number };
}

export interface CashTxListResponse {
  transactions: CashTransaction[];
  summary?: { total_in: number; total_out: number };
  total_cash_available: number;
  meta: { total: number; page: number; limit: number };
}

export interface CreditListResponse {
  credits: Credit[];
  summary?: { count: number; outstanding: number; receivable: number; payable: number; overdue_count: number; overdue: number };
  meta: { total: number; page: number; limit: number };
}

export interface ChequeListResponse {
  cheques: Cheque[];
  summary?: Partial<Record<'issued' | 'cleared' | 'bounced' | 'cancelled', { count: number; amount: number }>>;
  meta: { total: number; page: number; limit: number };
}

// Create payloads
export interface CreateBankPayload {
  account_number: string;
  account_holder_name: string;
  bank_name: string;
  branch_name?: string;
  branch_code?: string;
  account_type: 'savings' | 'current' | 'corporate' | 'other';
  opening_balance?: number;
  is_cheque_enabled?: boolean;
  is_card_enabled?: boolean;
}

export interface CreateCreditPayload {
  credit_type: 'payable' | 'receivable';
  amount: number;
  connected_party_type: 'supplier' | 'customer' | 'other';
  connected_party_uuid: string;
  start_date: string;
  due_date: string;
  branch_id?: string;
}

/** One credit in a party's statement, with what is paid and left */
export interface PartyCredit extends Credit {
  /** the bill (SAL-…) or purchase (PO-…) the credit came from */
  bill_no?: string | null;
  paid: number;
  remaining: number;
  overdue: boolean;
  payments: CreditPaymentRecord[];
}

export interface PartyTotals {
  count: number;
  open_count: number;
  total: number;
  paid: number;
  outstanding: number;
  overdue: number;
}

/** GET /finance/credits/party/:type/:uuid */
export interface PartyStatement {
  party: { type: 'supplier' | 'customer' | 'other'; uuid: string; name: string | null; phone: string | null };
  receivable: PartyTotals;
  payable: PartyTotals;
  credits: PartyCredit[];
  payments: (CreditPaymentRecord & { credit_code: string; credit_type: 'payable' | 'receivable' })[];
}

/** One payment for a party, spread over its open credits (oldest first unless allocations) */
export interface PartyPaymentPayload {
  amount: number;
  credit_type?: 'payable' | 'receivable';
  ledger_type: 'bank' | 'cash';
  bank_uuid?: string;
  remarks?: string;
  allocations?: { credit_uuid: string; amount: number }[];
}

export interface PartyPaymentResult {
  credit_type: 'payable' | 'receivable';
  amount: number;
  outstanding_after: number;
  allocations: { credit_uuid: string; credit_code: string; amount: number; remaining: number; status: string }[];
}

export interface PayCreditPayload {
  amount: number;
  ledger_type: 'bank' | 'cash';
  bank_uuid?: string;
  remarks?: string;
}

export interface CreateChequePayload {
  cheque_no: string;
  bank_uuid: string;
  issued_date: string;
  due_date?: string;
  amount: number;
  transaction_type: 'in' | 'out';
  reason?: string;
  branch_id?: string;
}

export interface CreateCashTxPayload {
  transaction_type: 'in' | 'out';
  amount: number;
  reason: string;
  connected_party_type?: 'supplier' | 'customer' | 'employee' | 'other';
  connected_party_uuid?: string;
  branch_id?: string;
}

export interface CreateBankTxPayload {
  bank_uuid: string;
  transaction_type: 'credit' | 'debit';
  amount: number;
  reason?: string;
  reference_type?: string;
  reference_uuid?: string;
}

// Legacy types kept for backward compatibility with old hooks
export interface Transaction {
  id: string;
  uuid: string;
  businessId: string;
  branchId: string;
  accountId: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  category: string;
  amount: number;
  referenceId?: string;
  description?: string;
  date: string;
  performedBy: string;
  status: 'COMPLETED' | 'PENDING' | 'CANCELLED';
  createdAt: string;
}

export interface CashFlowSummary {
  totalIncome: number;
  totalExpense: number;
  netCashFlow: number;
  period: string;
}
