import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { salesService } from '@/services/sales.service';
import { customerService } from '@/services/customer.service';
import {
  CreateSalePayload,
  SaveDraftPayload,
  CompleteDraftPayload,
  CreateReturnPayload,
} from '@/types/sales.types';
import { toast } from 'sonner';

export const SALE_KEYS = {
  all: ['sales'] as const,
  list: (params?: Record<string, unknown>) => ['sales', 'list', params] as const,
  detail: (uuid: string) => ['sales', 'detail', uuid] as const,
  search: (q: string, branchId?: string | null) => ['sales', 'stock-search', q, branchId] as const,
  customers: (q: string) => ['customers', 'search', q] as const,
  checkoutQueue: ['sales', 'checkout-queue'] as const,
};

export function useSales(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: SALE_KEYS.list(params),
    queryFn: () => salesService.listSales(params),
  });
}

export function useSaleDetail(uuid: string | null) {
  return useQuery({
    queryKey: SALE_KEYS.detail(uuid ?? ''),
    queryFn: () => salesService.getSale(uuid!),
    enabled: !!uuid,
  });
}

/** Live stock search for the POS product input */
export function useStockSearch(search: string, branchId?: string | null) {
  return useQuery({
    queryKey: SALE_KEYS.search(search, branchId),
    queryFn: () => salesService.searchStock(search, branchId),
    enabled: search.trim().length >= 1,
    staleTime: 10_000,
  });
}

/** Live customer search */
export function useCustomerSearch(search: string) {
  return useQuery({
    queryKey: SALE_KEYS.customers(search),
    queryFn: () => customerService.getCustomers({ search, limit: 10 }),
    enabled: search.trim().length >= 1,
    staleTime: 15_000,
  });
}

export function useCreateSale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateSalePayload) => salesService.createSale(payload),
    onSuccess: (sale) => {
      qc.invalidateQueries({ queryKey: SALE_KEYS.all });
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['quotations'] });
      toast.success(`Sale ${sale.sales_no} completed!`);
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to complete sale');
    },
  });
}

export function useSaveDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: SaveDraftPayload) => salesService.saveDraft(payload),
    onSuccess: (sale) => {
      qc.invalidateQueries({ queryKey: SALE_KEYS.all });
      toast.success(`Draft ${sale.sales_no} saved`);
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to save draft');
    },
  });
}

export function useCompleteDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, payload }: { uuid: string; payload: CompleteDraftPayload }) =>
      salesService.completeDraft(uuid, payload),
    onSuccess: (sale) => {
      qc.invalidateQueries({ queryKey: SALE_KEYS.all });
      qc.invalidateQueries({ queryKey: ['inventory'] });
      toast.success(`Draft ${sale.sales_no} completed!`);
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to complete draft');
    },
  });
}

export function useCancelSale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => salesService.cancelSale(uuid),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: SALE_KEYS.all });
      toast.success('Sale cancelled');
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to cancel sale');
    },
  });
}

export function useCreateReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ saleUuid, payload }: { saleUuid: string; payload: CreateReturnPayload }) =>
      salesService.createReturn(saleUuid, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: SALE_KEYS.all });
      qc.invalidateQueries({ queryKey: ['inventory'] });
      toast.success('Return processed successfully');
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to process return');
    },
  });
}

export function useCheckoutQueue() {
  return useQuery({
    queryKey: SALE_KEYS.checkoutQueue,
    queryFn: () => salesService.getCheckoutQueue(),
    refetchInterval: 30_000, // fallback polling — WebSocket is the primary update mechanism
    staleTime: 10_000,
  });
}

export function useCheckoutSale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => salesService.checkoutSale(uuid),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: SALE_KEYS.checkoutQueue });
      qc.invalidateQueries({ queryKey: SALE_KEYS.all });
      toast.success('Checked out successfully');
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Checkout failed');
    },
  });
}

export function useCreateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string; phone?: string; email?: string }) =>
      customerService.createCustomer(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['customers'] });
      toast.success('Customer created');
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to create customer');
    },
  });
}
