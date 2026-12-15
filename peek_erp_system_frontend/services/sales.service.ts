import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import { ApiResponse } from '@/types/api.types';
import {
  Sale,
  SaleListResponse,
  CreateSalePayload,
  SaveDraftPayload,
  CompleteDraftPayload,
  CreateReturnPayload,
  StockSearchResult,
  SaleSuggestion,
} from '@/types/sales.types';

export const salesService = {
  // ── Sales CRUD ──────────────────────────────────────────────────────────────

  async createSale(payload: CreateSalePayload): Promise<Sale> {
    const res = await apiClient.post<ApiResponse<Sale>>(API_ROUTES.BUSINESS.SALES, payload);
    return res.data.data;
  },

  async saveDraft(payload: SaveDraftPayload): Promise<Sale> {
    const res = await apiClient.post<ApiResponse<Sale>>(API_ROUTES.BUSINESS.SALE_DRAFT, payload);
    return res.data.data;
  },

  async completeDraft(uuid: string, payload: CompleteDraftPayload): Promise<Sale> {
    const res = await apiClient.put<ApiResponse<Sale>>(
      API_ROUTES.BUSINESS.SALE_COMPLETE(uuid),
      payload,
    );
    return res.data.data;
  },

  /** Goes well with these products; the one added last at the end. */
  async getSuggestions(products: string[]): Promise<SaleSuggestion[]> {
    const res = await apiClient.get<ApiResponse<SaleSuggestion[]>>(API_ROUTES.BUSINESS.SALE_SUGGESTIONS, {
      params: { products: products.join(',') },
    });
    return res.data.data;
  },

  async saveSuggestionResults(body: { sale_uuid: string; added: string[]; removed: string[] }): Promise<void> {
    await apiClient.post(API_ROUTES.BUSINESS.SALE_SUGGESTION_RESULTS, body);
  },

  async cancelSale(uuid: string): Promise<void> {
    await apiClient.put(API_ROUTES.BUSINESS.SALE_CANCEL(uuid));
  },

  async listSales(params?: Record<string, unknown>): Promise<SaleListResponse> {
    const res = await apiClient.get<ApiResponse<SaleListResponse>>(API_ROUTES.BUSINESS.SALES, {
      params,
    });
    const d = res.data.data;
    if (Array.isArray(d)) return { sales: d, meta: { total: d.length, page: 1, limit: 50 } };
    return d;
  },

  async getSale(uuid: string): Promise<Sale> {
    const res = await apiClient.get<ApiResponse<Sale>>(API_ROUTES.BUSINESS.SALE_BY_UUID(uuid));
    return res.data.data;
  },

  async createReturn(saleUuid: string, payload: CreateReturnPayload): Promise<unknown> {
    const res = await apiClient.post<ApiResponse<unknown>>(
      API_ROUTES.BUSINESS.SALE_RETURN(saleUuid),
      payload,
    );
    return res.data.data;
  },

  async getCheckoutQueue(): Promise<Sale[]> {
    const res = await apiClient.get<ApiResponse<Sale[]>>(API_ROUTES.BUSINESS.SALE_CHECKOUT_QUEUE);
    return res.data.data ?? [];
  },

  async checkoutSale(uuid: string): Promise<void> {
    await apiClient.patch(API_ROUTES.BUSINESS.SALE_CHECKOUT(uuid));
  },

  // ── Product / Stock search for billing ─────────────────────────────────────
  async searchStock(search: string, branchId?: string | null): Promise<StockSearchResult[]> {
    // Stock is returned per batch, so a product can take several rows — ask for
    // the API maximum so all matching products make it into the dropdown.
    const params: Record<string, string> = { search, limit: '100' };
    if (branchId) params.branch_id = branchId;

    const res = await apiClient.get<
      ApiResponse<{ stocks: StockSearchResult[] } | StockSearchResult[]>
    >(API_ROUTES.BUSINESS.INVENTORY, { params });

    const d = res.data.data;
    if (Array.isArray(d)) return d;
    return (d as { stocks?: StockSearchResult[] }).stocks ?? [];
  },
};
