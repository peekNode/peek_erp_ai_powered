import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import { ApiResponse } from '@/types/api.types';

export type ExpiryStatus = 'open' | 'expired' | 'soon' | 'handled';
export type ExpiryAction = 'dispose' | 'return' | 'replace' | 'handled' | 'fix_date';

export interface ExpiryBatch {
  uuid: string;
  branch_id: string;
  product_uuid: string;
  product_name: string;
  product_code: string;
  unit: string;
  expiry_date: string;
  days_left: number;
  available_quantity: string;
  purchase_price: string | null;
  selling_price: string;
  cost_value: string;
  expiry_action: string | null;
  expiry_action_note: string | null;
  expiry_action_at: string | null;
  last_supplier_uuid: string | null;
  last_supplier_name: string | null;
}

export interface ExpirySummary {
  alert_days: number;
  expired_count: number;
  expired_value: number;
  soon_count: number;
  soon_value: number;
  handled_count: number;
}

export interface ExpiryList {
  batches: ExpiryBatch[];
  summary: ExpirySummary;
  meta: { total: number; page: number; limit: number; total_pages: number };
}

export interface ExpiryActionPayload {
  action: ExpiryAction;
  stock_uuids: string[];
  note?: string;
  supplier_uuid?: string;
  settlement?: 'credit' | 'cash';
  due_date?: string;
  new_expiry_date?: string;
}

export interface ExpiryActionResult {
  action: ExpiryAction;
  batches: number;
  adjustments?: string[];
  value?: number;
}

export const expiryService = {
  async list(params: { status: ExpiryStatus; search?: string; page?: number; limit?: number; branch_id?: string }): Promise<ExpiryList> {
    const response = await apiClient.get<ApiResponse<ExpiryList>>(API_ROUTES.BUSINESS.STOCK_EXPIRY, { params });
    return response.data.data;
  },

  async act(payload: ExpiryActionPayload): Promise<ExpiryActionResult> {
    const response = await apiClient.post<ApiResponse<ExpiryActionResult>>(`${API_ROUTES.BUSINESS.STOCK_EXPIRY}/actions`, payload);
    return response.data.data;
  },
};
