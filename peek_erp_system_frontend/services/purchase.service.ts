import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import { ApiResponse } from '@/types/api.types';
import {
  Purchase,
  CreatePurchasePayload,
  CompletePurchasePayload,
  PurchaseListResponse,
  CashPaymentPayload,
  BankPaymentPayload,
  CreditPaymentPayload,
  ChequePaymentPayload,
} from '@/types/purchase.types';
import { BankAccount, Cheque } from '@/types/finance.types';

export const purchaseService = {
  async createPurchase(payload: CreatePurchasePayload): Promise<Purchase> {
    const res = await apiClient.post<ApiResponse<Purchase>>(
      API_ROUTES.BUSINESS.PURCHASES,
      payload,
    );
    return res.data.data;
  },

  async listPurchases(params?: Record<string, unknown>): Promise<PurchaseListResponse> {
    const res = await apiClient.get<ApiResponse<PurchaseListResponse>>(
      API_ROUTES.BUSINESS.PURCHASES,
      { params },
    );
    const d = res.data.data;
    if (Array.isArray(d)) return { purchases: d, meta: { total: d.length, page: 1, limit: 50 } };
    return d;
  },

  async getPurchase(uuid: string): Promise<Purchase> {
    const res = await apiClient.get<ApiResponse<Purchase>>(
      API_ROUTES.BUSINESS.PURCHASE_BY_UUID(uuid),
    );
    return res.data.data;
  },

  async receivePurchase(uuid: string): Promise<void> {
    await apiClient.put(API_ROUTES.BUSINESS.PURCHASE_RECEIVE(uuid));
  },

  async cancelPurchase(uuid: string): Promise<void> {
    await apiClient.put(API_ROUTES.BUSINESS.PURCHASE_CANCEL(uuid));
  },

  /** Atomic: receive stock + record payment in one backend transaction */
  async completePurchase(uuid: string, payload: CompletePurchasePayload): Promise<{ purchase_no: string }> {
    const res = await apiClient.put<ApiResponse<{ purchase_no: string }>>(
      API_ROUTES.BUSINESS.PURCHASE_COMPLETE(uuid),
      payload,
    );
    return res.data.data;
  },

  // Finance — Banks
  async getBanks(): Promise<BankAccount[]> {
    const res = await apiClient.get<ApiResponse<{ banks?: BankAccount[] } | BankAccount[]>>(
      API_ROUTES.BUSINESS.FINANCE_BANKS,
    );
    const d = res.data.data;
    if (Array.isArray(d)) return d;
    return (d as { banks?: BankAccount[] }).banks ?? [];
  },

  // Finance — Cheques
  async getCheques(params?: Record<string, unknown>): Promise<Cheque[]> {
    const res = await apiClient.get<ApiResponse<{ cheques?: Cheque[] } | Cheque[]>>(
      API_ROUTES.BUSINESS.FINANCE_CHEQUES,
      { params },
    );
    const d = res.data.data;
    if (Array.isArray(d)) return d;
    return (d as { cheques?: Cheque[] }).cheques ?? [];
  },

  async createChequePayment(payload: ChequePaymentPayload): Promise<Cheque> {
    const res = await apiClient.post<ApiResponse<Cheque>>(
      API_ROUTES.BUSINESS.FINANCE_CHEQUES,
      payload,
    );
    return res.data.data;
  },

  // Finance — Cash
  async createCashPayment(payload: CashPaymentPayload): Promise<void> {
    await apiClient.post(API_ROUTES.BUSINESS.FINANCE_CASH, payload);
  },

  // Finance — Bank Transfer
  async createBankPayment(payload: BankPaymentPayload): Promise<void> {
    await apiClient.post(API_ROUTES.BUSINESS.FINANCE_BANK_TX, payload);
  },

  // Finance — Credit
  async createCreditPayment(payload: CreditPaymentPayload): Promise<void> {
    await apiClient.post(API_ROUTES.BUSINESS.FINANCE_CREDITS, payload);
  },
};
