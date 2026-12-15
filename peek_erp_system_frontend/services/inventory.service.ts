import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import { ApiResponse } from '@/types/api.types';
import {
  StockListResponse,
  MovementsListResponse,
  AdjustmentsListResponse,
  StockAdjustment,
  CreateAdjustmentPayload,
} from '@/types/inventory.types';

const emptyMeta = { total: 0, page: 1, limit: 20, total_pages: 1 };

export const inventoryService = {
  // ── Current Stock ────────────────────────────────────────────────────────────

  async listCurrentStock(params?: Record<string, any>): Promise<StockListResponse> {
    const response = await apiClient.get<ApiResponse<any>>(API_ROUTES.BUSINESS.INVENTORY, { params });
    const d = response.data.data ?? {};
    return {
      stocks: d.stocks ?? [],
      summary: d.summary,
      meta: d.meta ?? emptyMeta,
    };
  },

  async searchStock(search: string, branchId?: string): Promise<StockListResponse> {
    const params: Record<string, any> = { search, limit: 20, page: 1 };
    if (branchId) params.branch_id = branchId;
    return this.listCurrentStock(params);
  },

  // ── Stock Movements ──────────────────────────────────────────────────────────

  async listMovements(params?: Record<string, any>): Promise<MovementsListResponse> {
    const response = await apiClient.get<ApiResponse<any>>(API_ROUTES.BUSINESS.STOCK_MOVEMENTS, { params });
    const d = response.data.data ?? {};
    return {
      movements: d.movements ?? [],
      meta: d.meta ?? emptyMeta,
    };
  },

  // ── Stock Adjustments ────────────────────────────────────────────────────────

  async listAdjustments(params?: Record<string, any>): Promise<AdjustmentsListResponse> {
    const response = await apiClient.get<ApiResponse<any>>(API_ROUTES.BUSINESS.STOCK_ADJUSTMENTS, { params });
    const d = response.data.data ?? {};
    return {
      adjustments: d.adjustments ?? [],
      meta: d.meta ?? emptyMeta,
    };
  },

  async createAdjustment(payload: CreateAdjustmentPayload): Promise<StockAdjustment> {
    const response = await apiClient.post<ApiResponse<any>>(API_ROUTES.BUSINESS.STOCK_ADJUSTMENTS, payload);
    return response.data.data;
  },

  async approveAdjustment(uuid: string): Promise<void> {
    await apiClient.put(`${API_ROUTES.BUSINESS.STOCK_ADJUSTMENTS}/${uuid}/approve`);
  },

  async rejectAdjustment(uuid: string): Promise<void> {
    await apiClient.put(`${API_ROUTES.BUSINESS.STOCK_ADJUSTMENTS}/${uuid}/reject`);
  },
};
