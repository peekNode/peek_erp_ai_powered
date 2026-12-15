import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { inventoryService } from '@/services/inventory.service';
import { CreateAdjustmentPayload } from '@/types/inventory.types';
import { toast } from 'sonner';

// ─── Current Stock ─────────────────────────────────────────────────────────────

export function useCurrentStock(params?: Record<string, any>) {
  return useQuery({
    queryKey: ['inventory', 'stock', params],
    queryFn: () => inventoryService.listCurrentStock(params),
  });
}

export function useSearchStock(search: string, branchId?: string) {
  return useQuery({
    queryKey: ['inventory', 'stock', 'search', search, branchId],
    queryFn: () => inventoryService.searchStock(search, branchId),
    enabled: search.length >= 2,
    staleTime: 5000,
  });
}

// ─── Stock Movements ───────────────────────────────────────────────────────────

export function useStockMovements(params?: Record<string, any>) {
  return useQuery({
    queryKey: ['inventory', 'movements', params],
    queryFn: () => inventoryService.listMovements(params),
  });
}

// ─── Stock Adjustments ─────────────────────────────────────────────────────────

export function useStockAdjustments(params?: Record<string, any>) {
  return useQuery({
    queryKey: ['inventory', 'adjustments', params],
    queryFn: () => inventoryService.listAdjustments(params),
  });
}

export function useCreateAdjustment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateAdjustmentPayload) => inventoryService.createAdjustment(payload),
    onSuccess: () => {
      toast.success('Adjustment submitted for approval');
      qc.invalidateQueries({ queryKey: ['inventory', 'adjustments'] });
    },
    onError: (err: any) =>
      toast.error(err.response?.data?.message || 'Failed to create adjustment'),
  });
}

export function useApproveAdjustment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => inventoryService.approveAdjustment(uuid),
    onSuccess: (data: any) => {
      const loss = data?.data?.total_loss_amount ?? data?.total_loss_amount;
      if (loss && Number(loss) > 0) {
        toast.success(`Approved — $${Number(loss).toFixed(2)} inventory loss recorded`);
      } else {
        toast.success('Adjustment approved — stock updated');
      }
      // Invalidate all inventory queries so stock levels, movements and adjustments refresh
      qc.invalidateQueries({ queryKey: ['inventory'] });
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || 'Failed to approve adjustment';
      toast.error(msg);
    },
  });
}

export function useRejectAdjustment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => inventoryService.rejectAdjustment(uuid),
    onSuccess: () => {
      toast.success('Adjustment rejected');
      qc.invalidateQueries({ queryKey: ['inventory', 'adjustments'] });
    },
    onError: (err: any) =>
      toast.error(err.response?.data?.message || 'Failed to reject adjustment'),
  });
}
