import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import type {
  InstallmentPlan,
  InstallmentContract,
  UpsertPlanPayload,
  CalculatePayload,
  CalculateResult,
  RecordPaymentPayload,
  PaymentPreview,
  InstallmentReceipt,
} from '@/types/installment.types';

export type ContractSummary = Record<'total' | 'active' | 'completed' | 'defaulted' | 'cancelled', number>;

export const installmentService = {
  // ── Plans ────────────────────────────────────────────────────────────────

  async upsertPlan(payload: UpsertPlanPayload): Promise<InstallmentPlan> {
    const res = await apiClient.post(API_ROUTES.BUSINESS.INSTALLMENT_PLANS, payload);
    return res.data.data;
  },

  async getPlanByProduct(productUuid: string): Promise<InstallmentPlan | null> {
    const res = await apiClient.get(API_ROUTES.BUSINESS.INSTALLMENT_PLAN_BY_PRODUCT(productUuid));
    return res.data.data ?? null;
  },

  async listPlans(params?: Record<string, unknown>): Promise<{ plans: InstallmentPlan[]; meta: { total: number } }> {
    const res = await apiClient.get(API_ROUTES.BUSINESS.INSTALLMENT_PLANS, { params });
    return { plans: res.data.plans ?? [], meta: res.data.meta ?? { total: 0 } };
  },

  // ── Calculator ───────────────────────────────────────────────────────────

  async calculate(payload: CalculatePayload): Promise<CalculateResult> {
    const res = await apiClient.post(API_ROUTES.BUSINESS.INSTALLMENT_CALCULATE, payload);
    return res.data.data;
  },

  // ── Contracts ────────────────────────────────────────────────────────────

  async listContracts(params?: Record<string, unknown>): Promise<{ contracts: InstallmentContract[]; summary?: ContractSummary; meta: { total: number } }> {
    const res = await apiClient.get(API_ROUTES.BUSINESS.INSTALLMENT_CONTRACTS, { params });
    return { contracts: res.data.contracts ?? [], summary: res.data.summary, meta: res.data.meta ?? { total: 0 } };
  },

  async getContract(uuid: string): Promise<InstallmentContract> {
    const res = await apiClient.get(API_ROUTES.BUSINESS.INSTALLMENT_CONTRACT_BY_UUID(uuid));
    return res.data.data;
  },

  async updateContractStatus(uuid: string, status: string): Promise<void> {
    await apiClient.patch(API_ROUTES.BUSINESS.INSTALLMENT_CONTRACT_STATUS(uuid), { status });
  },

  // ── Payments ─────────────────────────────────────────────────────────────

  async recordPayment(contractUuid: string, payload: RecordPaymentPayload): Promise<{ receipt: InstallmentReceipt }> {
    const res = await apiClient.post(API_ROUTES.BUSINESS.INSTALLMENT_PAYMENTS(contractUuid), payload);
    return res.data.data;
  },

  /** How an amount would be divided. Saves nothing. */
  async previewPayment(contractUuid: string, amount: number): Promise<PaymentPreview> {
    const res = await apiClient.post(`${API_ROUTES.BUSINESS.INSTALLMENT_PAYMENTS(contractUuid)}/preview`, { amount });
    return res.data.data;
  },
};
