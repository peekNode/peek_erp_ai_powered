import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { installmentService } from '@/services/installment.service';
import type {
  UpsertPlanPayload,
  CalculatePayload,
  RecordPaymentPayload,
} from '@/types/installment.types';

const INSTALLMENT_KEYS = {
  plans: ['installment', 'plans'] as const,
  planByProduct: (productUuid: string) => ['installment', 'plans', productUuid] as const,
  contracts: (params?: object) => ['installment', 'contracts', params] as const,
  contract: (uuid: string) => ['installment', 'contract', uuid] as const,
};

export function useInstallmentPlans(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: INSTALLMENT_KEYS.plans,
    queryFn: () => installmentService.listPlans(params),
  });
}

export function usePlanByProduct(productUuid: string | null | undefined) {
  return useQuery({
    queryKey: INSTALLMENT_KEYS.planByProduct(productUuid ?? ''),
    queryFn: () => installmentService.getPlanByProduct(productUuid!),
    enabled: !!productUuid,
  });
}

export function useUpsertInstallmentPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpsertPlanPayload) => installmentService.upsertPlan(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: INSTALLMENT_KEYS.plans });
      toast.success('Installment plan saved.');
    },
    onError: () => toast.error('Failed to save installment plan.'),
  });
}

export function useInstallmentCalculate() {
  return useMutation({
    mutationFn: (payload: CalculatePayload) => installmentService.calculate(payload),
  });
}

export function useInstallmentContracts(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: INSTALLMENT_KEYS.contracts(params),
    queryFn: () => installmentService.listContracts(params),
  });
}

export function useInstallmentContract(uuid: string | null) {
  return useQuery({
    queryKey: INSTALLMENT_KEYS.contract(uuid ?? ''),
    queryFn: () => installmentService.getContract(uuid!),
    enabled: !!uuid,
  });
}

export function useUpdateContractStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, status }: { uuid: string; status: string }) =>
      installmentService.updateContractStatus(uuid, status),
    onSuccess: (_, { uuid }) => {
      qc.invalidateQueries({ queryKey: INSTALLMENT_KEYS.contracts() });
      qc.invalidateQueries({ queryKey: INSTALLMENT_KEYS.contract(uuid) });
      toast.success('Contract status updated.');
    },
    onError: () => toast.error('Failed to update contract status.'),
  });
}

export function useRecordInstallmentPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ contractUuid, payload }: { contractUuid: string; payload: RecordPaymentPayload }) =>
      installmentService.recordPayment(contractUuid, payload),
    onSuccess: ({ receipt }) => {
      qc.invalidateQueries({ queryKey: ['installment'] });
      toast.success(`Payment saved, receipt ${receipt.receipt_code}`);
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      toast.error(err.response?.data?.message ?? 'Failed to record payment.'),
  });
}

/** How an amount would be divided over the instalments, calculated by the server. */
export function usePaymentPreview(contractUuid: string, amount: number) {
  return useQuery({
    queryKey: ['installment', 'preview', contractUuid, amount],
    queryFn: () => installmentService.previewPayment(contractUuid, amount),
    enabled: amount > 0,
    placeholderData: keepPreviousData,
    retry: false,
    gcTime: 0,
  });
}
