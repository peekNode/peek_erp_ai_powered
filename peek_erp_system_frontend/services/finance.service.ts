import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import { ApiResponse } from '@/types/api.types';
import {
  BankAccount,
  BankListResponse,
  BankTransaction,
  BankTxListResponse,
  CashTransaction,
  CashTxListResponse,
  Credit,
  CreditListResponse,
  Cheque,
  ChequeListResponse,
  FinanceOverview,
  CreateBankPayload,
  CreateCreditPayload,
  PayCreditPayload,
  PartyStatement,
  PartyPaymentPayload,
  PartyPaymentResult,
  CreateChequePayload,
  CreateCashTxPayload,
  CreateBankTxPayload,
} from '@/types/finance.types';

function extractList<T>(
  data: { banks?: T[]; cheques?: T[]; credits?: T[]; transactions?: T[] } | T[],
  key: keyof { banks: T[]; cheques: T[]; credits: T[]; transactions: T[] },
): T[] {
  if (Array.isArray(data)) return data;
  return (data as Record<string, T[]>)[key as string] ?? [];
}

export const financeService = {
  // ── Overview ───────────────────────────────────────────────────────────────
  async getOverview(): Promise<FinanceOverview> {
    const res = await apiClient.get<ApiResponse<FinanceOverview>>(
      API_ROUTES.BUSINESS.FINANCE_OVERVIEW,
    );
    return res.data.data;
  },

  // ── Banks ──────────────────────────────────────────────────────────────────
  async listBanks(params?: Record<string, unknown>): Promise<BankListResponse> {
    const res = await apiClient.get<ApiResponse<BankListResponse | BankAccount[]>>(
      API_ROUTES.BUSINESS.FINANCE_BANKS,
      { params },
    );
    const d = res.data.data;
    if (Array.isArray(d)) return { banks: d, meta: { total: d.length, page: 1, limit: 50 } };
    return d as BankListResponse;
  },

  async createBank(payload: CreateBankPayload): Promise<BankAccount> {
    const res = await apiClient.post<ApiResponse<BankAccount>>(
      API_ROUTES.BUSINESS.FINANCE_BANKS,
      payload,
    );
    return res.data.data;
  },

  async toggleBankStatus(uuid: string): Promise<void> {
    await apiClient.put(API_ROUTES.BUSINESS.FINANCE_BANK_STATUS(uuid));
  },

  // ── Bank Transactions ──────────────────────────────────────────────────────
  async listBankTransactions(
    params?: Record<string, unknown>,
  ): Promise<BankTxListResponse> {
    const res = await apiClient.get<ApiResponse<BankTxListResponse | BankTransaction[]>>(
      API_ROUTES.BUSINESS.FINANCE_BANK_TX,
      { params },
    );
    const d = res.data.data;
    if (Array.isArray(d))
      return { transactions: d, meta: { total: d.length, page: 1, limit: 50 } };
    return d as BankTxListResponse;
  },

  async createBankTransaction(payload: CreateBankTxPayload): Promise<BankTransaction> {
    const res = await apiClient.post<ApiResponse<BankTransaction>>(
      API_ROUTES.BUSINESS.FINANCE_BANK_TX,
      payload,
    );
    return res.data.data;
  },

  // ── Cash Transactions ──────────────────────────────────────────────────────
  async listCashTransactions(
    params?: Record<string, unknown>,
  ): Promise<CashTxListResponse> {
    const res = await apiClient.get<ApiResponse<CashTxListResponse | CashTransaction[]>>(
      API_ROUTES.BUSINESS.FINANCE_CASH,
      { params },
    );
    const d = res.data.data;
    if (Array.isArray(d))
      return { transactions: d, total_cash_available: 0, meta: { total: d.length, page: 1, limit: 50 } };
    return d as CashTxListResponse;
  },

  async createCashTransaction(payload: CreateCashTxPayload): Promise<CashTransaction> {
    const res = await apiClient.post<ApiResponse<CashTransaction>>(
      API_ROUTES.BUSINESS.FINANCE_CASH,
      payload,
    );
    return res.data.data;
  },

  // ── Credits ────────────────────────────────────────────────────────────────
  async listCredits(params?: Record<string, unknown>): Promise<CreditListResponse> {
    const res = await apiClient.get<ApiResponse<CreditListResponse | Credit[]>>(
      API_ROUTES.BUSINESS.FINANCE_CREDITS,
      { params },
    );
    const d = res.data.data;
    if (Array.isArray(d)) return { credits: d, meta: { total: d.length, page: 1, limit: 50 } };
    return d as CreditListResponse;
  },

  async createCredit(payload: CreateCreditPayload): Promise<Credit> {
    const res = await apiClient.post<ApiResponse<Credit>>(
      API_ROUTES.BUSINESS.FINANCE_CREDITS,
      payload,
    );
    return res.data.data;
  },

  async payCredit(uuid: string, payload: PayCreditPayload): Promise<void> {
    await apiClient.post(API_ROUTES.BUSINESS.FINANCE_CREDIT_PAYMENT(uuid), payload);
  },

  /** A customer's or supplier's credits, payments and totals */
  async getPartyCredits(type: string, uuid: string): Promise<PartyStatement> {
    const res = await apiClient.get<ApiResponse<PartyStatement>>(
      `${API_ROUTES.BUSINESS.FINANCE_CREDITS}/party/${type}/${uuid}`,
    );
    return res.data.data;
  },

  /** One payment from or to a party, spread over its open credits */
  async payParty(type: string, uuid: string, payload: PartyPaymentPayload): Promise<PartyPaymentResult> {
    const res = await apiClient.post<ApiResponse<PartyPaymentResult>>(
      `${API_ROUTES.BUSINESS.FINANCE_CREDITS}/party/${type}/${uuid}/payments`,
      payload,
    );
    return res.data.data;
  },

  // ── Cheques ────────────────────────────────────────────────────────────────
  async listCheques(params?: Record<string, unknown>): Promise<ChequeListResponse> {
    const res = await apiClient.get<ApiResponse<ChequeListResponse | Cheque[]>>(
      API_ROUTES.BUSINESS.FINANCE_CHEQUES,
      { params },
    );
    const d = res.data.data;
    if (Array.isArray(d)) return { cheques: d, meta: { total: d.length, page: 1, limit: 50 } };
    return d as ChequeListResponse;
  },

  async createCheque(payload: CreateChequePayload): Promise<Cheque> {
    const res = await apiClient.post<ApiResponse<Cheque>>(
      API_ROUTES.BUSINESS.FINANCE_CHEQUES,
      payload,
    );
    return res.data.data;
  },

  async updateChequeStatus(
    uuid: string,
    status: 'cleared' | 'bounced' | 'cancelled',
  ): Promise<void> {
    await apiClient.put(API_ROUTES.BUSINESS.FINANCE_CHEQUE_STATUS(uuid), { status });
  },

  // ── Legacy helpers (used by purchase flow) ─────────────────────────────────
  async getBanks(): Promise<BankAccount[]> {
    const r = await financeService.listBanks();
    return r.banks;
  },

  async getCheques(params?: Record<string, unknown>): Promise<Cheque[]> {
    const r = await financeService.listCheques(params);
    return r.cheques;
  },

  // Legacy methods kept for old hooks (no-ops / redirects to new API)
  async getBankAccounts(): Promise<BankAccount[]> {
    return financeService.getBanks();
  },

  async getTransactions(): Promise<CashTransaction[]> {
    const r = await financeService.listCashTransactions();
    return r.transactions;
  },

  async getCashFlowSummary(): Promise<{ totalIncome: number; totalExpense: number; netCashFlow: number; period: string }> {
    const r = await financeService.listCashTransactions();
    const inflow = r.transactions
      .filter((t) => t.transaction_type === 'in')
      .reduce((s, t) => s + Number(t.amount), 0);
    const outflow = r.transactions
      .filter((t) => t.transaction_type === 'out')
      .reduce((s, t) => s + Number(t.amount), 0);
    return { totalIncome: inflow, totalExpense: outflow, netCashFlow: inflow - outflow, period: 'all' };
  },

  async createTransaction(payload: Partial<CashTransaction>): Promise<CashTransaction> {
    return financeService.createCashTransaction({
      transaction_type: payload.transaction_type ?? 'out',
      amount: payload.amount ?? 0,
      reason: 'Manual entry',
    });
  },
};
