import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import apiClient from '@/services/apiClient';
import type { CreateQuotationPayload, Quotation, QuotationList } from '@/types/quotation.types';

const URL = '/sales/quotations';
const KEY = ['quotations'];

const failed = (fallback: string) => (err: unknown) =>
  toast.error((err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback);

export const getQuotation = async (uuid: string): Promise<Quotation> =>
  (await apiClient.get(`${URL}/${uuid}`)).data.data;

export function useQuotations(params: { page: number; limit: number; search?: string; status?: string }) {
  return useQuery({
    queryKey: [...KEY, params],
    queryFn: async (): Promise<QuotationList> => (await apiClient.get(URL, { params })).data.data,
    placeholderData: keepPreviousData,
  });
}

export function useCreateQuotation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreateQuotationPayload): Promise<Quotation> =>
      (await apiClient.post(URL, payload)).data.data,
    onSuccess: (q) => {
      qc.invalidateQueries({ queryKey: KEY });
      toast.success(`Quotation ${q.quotation_no} saved`);
    },
    onError: failed('The quotation could not be saved'),
  });
}

export function useCancelQuotation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => apiClient.patch(`${URL}/${uuid}/cancel`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      toast.success('Quotation cancelled');
    },
    onError: failed('The quotation could not be cancelled'),
  });
}
