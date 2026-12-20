'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { financeService } from '@/services/finance.service';
import {
  CreateBankPayload,
  CreateBankTxPayload,
  CreateCashTxPayload,
  CreateChequePayload,
  CreateCreditPayload,
  PayCreditPayload,
  PartyPaymentPayload,
} from '@/types/finance.types';
import { toast } from 'sonner';

// ─── Query keys ──────────────────────────────────────────────────────────────

export const FINANCE_KEYS = {
  overview: ['finance', 'overview'] as const,
  banks: (params?: Record<string, unknown>) => ['finance', 'banks', params] as const,
  bankTx: (params?: Record<string, unknown>) => ['finance', 'bank-tx', params] as const,
  cashTx: (params?: Record<string, unknown>) => ['finance', 'cash-tx', params] as const,
  credits: (params?: Record<string, unknown>) => ['finance', 'credits', params] as const,
  cheques: (params?: Record<string, unknown>) => ['finance', 'cheques', params] as const,
  party: (type: string, uuid: string) => ['finance', 'credits', 'party', type, uuid] as const,
};

// ─── Query hooks ─────────────────────────────────────────────────────────────

export function useFinanceOverview() {
  return useQuery({
    queryKey: FINANCE_KEYS.overview,
    queryFn: () => financeService.getOverview(),
    staleTime: 30_000,
    retry: 1,
  });
}

export function useBanks(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: FINANCE_KEYS.banks(params),
    queryFn: () => financeService.listBanks(params),
    staleTime: 60_000,
    retry: 1,
  });
}

export function useBankTransactions(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: FINANCE_KEYS.bankTx(params),
    queryFn: () => financeService.listBankTransactions(params),
    staleTime: 20_000,
    retry: 1,
  });
}

export function useCashTransactions(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: FINANCE_KEYS.cashTx(params),
    queryFn: () => financeService.listCashTransactions(params),
    staleTime: 20_000,
    retry: 1,
  });
}

export function useCredits(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: FINANCE_KEYS.credits(params),
    queryFn: () => financeService.listCredits(params),
    staleTime: 20_000,
    retry: 1,
  });
}

export function useCheques(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: FINANCE_KEYS.cheques(params),
    queryFn: () => financeService.listCheques(params),
    staleTime: 20_000,
    retry: 1,
  });
}

// ─── Mutation hooks ───────────────────────────────────────────────────────────

export function useCreateBank() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateBankPayload) => financeService.createBank(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'banks'] });
      qc.invalidateQueries({ queryKey: FINANCE_KEYS.overview });
      toast.success('Bank account created');
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to create bank account');
    },
  });
}

export function useToggleBankStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => financeService.toggleBankStatus(uuid),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'banks'] });
      toast.success('Bank status updated');
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to update bank status');
    },
  });
}

export function useCreateBankTx() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateBankTxPayload) => financeService.createBankTransaction(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'bank-tx'] });
      qc.invalidateQueries({ queryKey: ['finance', 'banks'] });
      qc.invalidateQueries({ queryKey: FINANCE_KEYS.overview });
      toast.success('Bank transaction recorded');
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to record bank transaction');
    },
  });
}

export function useCreateCashTx() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateCashTxPayload) => financeService.createCashTransaction(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'cash-tx'] });
      qc.invalidateQueries({ queryKey: FINANCE_KEYS.overview });
      toast.success('Cash transaction recorded');
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to record cash transaction');
    },
  });
}

export function useCreateCredit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateCreditPayload) => financeService.createCredit(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'credits'] });
      qc.invalidateQueries({ queryKey: FINANCE_KEYS.overview });
      toast.success('Credit record created');
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to create credit');
    },
  });
}

export function usePayCredit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, payload }: { uuid: string; payload: PayCreditPayload }) =>
      financeService.payCredit(uuid, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'credits'] });
      qc.invalidateQueries({ queryKey: ['finance', 'bank-tx'] });
      qc.invalidateQueries({ queryKey: ['finance', 'cash-tx'] });
      qc.invalidateQueries({ queryKey: ['finance', 'banks'] });
      qc.invalidateQueries({ queryKey: FINANCE_KEYS.overview });
      toast.success('Credit payment recorded');
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to record payment');
    },
  });
}

/** A customer's or supplier's credits and payments */
export function usePartyCredits(type?: string, uuid?: string) {
  return useQuery({
    queryKey: FINANCE_KEYS.party(type ?? '', uuid ?? ''),
    queryFn: () => financeService.getPartyCredits(type!, uuid!),
    enabled: !!type && !!uuid,
  });
}

/** One payment for a party, spread over its open credits */
export function usePayParty(type: string, uuid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: PartyPaymentPayload) => financeService.payParty(type, uuid, payload),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['finance', 'credits'] });
      qc.invalidateQueries({ queryKey: ['finance', 'bank-tx'] });
      qc.invalidateQueries({ queryKey: ['finance', 'cash-tx'] });
      qc.invalidateQueries({ queryKey: ['finance', 'banks'] });
      qc.invalidateQueries({ queryKey: FINANCE_KEYS.overview });
      const n = r.allocations.length;
      toast.success(`Payment of ${r.amount.toFixed(2)} recorded on ${n} credit${n === 1 ? '' : 's'}`);
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to record payment');
    },
  });
}

export function useCreateCheque() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateChequePayload) => financeService.createCheque(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'cheques'] });
      qc.invalidateQueries({ queryKey: FINANCE_KEYS.overview });
      toast.success('Cheque issued');
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to create cheque');
    },
  });
}

export function useUpdateChequeStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      uuid,
      status,
    }: {
      uuid: string;
      status: 'cleared' | 'bounced' | 'cancelled';
    }) => financeService.updateChequeStatus(uuid, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'cheques'] });
      qc.invalidateQueries({ queryKey: ['finance', 'banks'] });
      qc.invalidateQueries({ queryKey: FINANCE_KEYS.overview });
      toast.success('Cheque status updated');
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to update cheque status');
    },
  });
}

// ─── Legacy hooks (kept for backward compatibility with purchase flow) ────────

export function useBankAccounts() {
  return useQuery({
    queryKey: ['finance', 'accounts'],
    queryFn: () => financeService.getBankAccounts(),
  });
}

export function useTransactions(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: ['finance', 'transactions', params],
    queryFn: () => financeService.getTransactions(),
  });
}

export function useCashFlowSummary(period: string = 'monthly') {
  return useQuery({
    queryKey: ['finance', 'summary', period],
    queryFn: () => financeService.getCashFlowSummary(),
  });
}

// Finance banks hook (used in purchase flow)
export function useFinanceBanks() {
  return useQuery({
    queryKey: ['finance', 'banks'],
    queryFn: () => financeService.getBanks(),
    staleTime: 5 * 60 * 1000,
  });
}

// Cheques for a specific date (used in purchase flow)
export function useChequesForDate(issuedDate: string | null) {
  return useQuery({
    queryKey: ['finance', 'cheques', { issued_date: issuedDate }],
    queryFn: () => financeService.getCheques({ issued_date: issuedDate }),
    enabled: !!issuedDate,
  });
}
