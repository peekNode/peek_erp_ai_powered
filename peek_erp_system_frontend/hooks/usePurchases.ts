import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { purchaseService } from '@/services/purchase.service';
import {
  CreatePurchasePayload,
  CashPaymentPayload,
  BankPaymentPayload,
  CreditPaymentPayload,
  ChequePaymentPayload,
} from '@/types/purchase.types';
import { toast } from 'sonner';

export const PURCHASE_KEYS = {
  all: ['purchases'] as const,
  list: (params?: Record<string, unknown>) => ['purchases', 'list', params] as const,
  detail: (uuid: string) => ['purchases', 'detail', uuid] as const,
  banks: ['finance', 'banks'] as const,
  cheques: (params?: Record<string, unknown>) => ['finance', 'cheques', params] as const,
};

export function usePurchases(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: PURCHASE_KEYS.list(params),
    queryFn: () => purchaseService.listPurchases(params),
  });
}

export function usePurchaseDetail(uuid: string | null) {
  return useQuery({
    queryKey: PURCHASE_KEYS.detail(uuid ?? ''),
    queryFn: () => purchaseService.getPurchase(uuid!),
    enabled: !!uuid,
  });
}

export function useCreatePurchase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreatePurchasePayload) => purchaseService.createPurchase(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: PURCHASE_KEYS.all });
    },
  });
}

export function useReceivePurchase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => purchaseService.receivePurchase(uuid),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: PURCHASE_KEYS.all });
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['stock'] });
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to mark as received');
    },
  });
}

export function useCancelPurchase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => purchaseService.cancelPurchase(uuid),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: PURCHASE_KEYS.all });
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to cancel purchase');
    },
  });
}

export function useFinanceBanks() {
  return useQuery({
    queryKey: PURCHASE_KEYS.banks,
    queryFn: () => purchaseService.getBanks(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useChequesForDate(issuedDate: string | null) {
  return useQuery({
    queryKey: PURCHASE_KEYS.cheques({ issued_date: issuedDate }),
    queryFn: () => purchaseService.getCheques({ issued_date: issuedDate }),
    enabled: !!issuedDate,
  });
}

export function useCreateCashPayment() {
  return useMutation({
    mutationFn: (payload: CashPaymentPayload) => purchaseService.createCashPayment(payload),
  });
}

export function useCreateBankPayment() {
  return useMutation({
    mutationFn: (payload: BankPaymentPayload) => purchaseService.createBankPayment(payload),
  });
}

export function useCreateCreditRecord() {
  return useMutation({
    mutationFn: (payload: CreditPaymentPayload) => purchaseService.createCreditPayment(payload),
  });
}

export function useCreateChequePayment() {
  return useMutation({
    mutationFn: (payload: ChequePaymentPayload) => purchaseService.createChequePayment(payload),
  });
}
