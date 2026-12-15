import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import {
  AnalyticsDashboardStats,
  RevenueDataPoint,
  BranchPerformance,
  SalesAnalysisResult,
  InventoryAnalysisResult,
  CustomerAnalysisResult,
  ProfitAnalysisResult,
  SupplierAnalysisResult,
  BasketAnalysisResult,
  TransactionAnalysisResult,
  DiscountAnalysisResult,
  DemandForecastResult,
  TimeAnalysisResult,
  PricingAnalysisResult,
  TopProductItem,
  AnalyticsFilters,
} from '@/types/analytics.types';
import { ApiResponse } from '@/types/api.types';
import { useBusinessStore } from '@/store/business.store';

type OverviewTotals = { revenue: number; orders: number; profit: number; customers: number };

type OverviewResponse = {
  current: OverviewTotals;
  previous: OverviewTotals | null;
  today: { revenue: number; orders: number };
  low_stock: number;
  pending_purchases: number;
  trend: { date: string; revenue: number; orders: number; expenses: number; profit: number }[];
  branches: { branch_id: string; revenue: number; orders: number }[];
};

type OverviewParams = { startDate?: string; endDate?: string; branchId?: string };

const daysAgo = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
};

async function fetchOverview(params?: OverviewParams): Promise<OverviewResponse> {
  const res = await apiClient.get<ApiResponse<OverviewResponse>>(API_ROUTES.ANALYTICS.OVERVIEW, {
    params: {
      start_date: params?.startDate,
      end_date: params?.endDate,
      branch_id: params?.branchId,
    },
  });
  return res.data.data;
}

const percentChange = (current: number, previous: number): number => {
  if (!previous) return current ? 100 : 0;
  return ((current - previous) / previous) * 100;
};

const buildDateParams = (filters?: Partial<AnalyticsFilters>) => ({
  start_date: filters?.startDate,
  end_date: filters?.endDate,
  branch_id: filters?.branchId,
  group_by: filters?.groupBy ?? 'day',
});

export const analyticsService = {
  // ─── Legacy / Overview ──────────────────────────────────────────────────────

  /** Totals for a period (last 30 days by default) against the equally long period before it. */
  async getDashboardStats(params?: OverviewParams): Promise<AnalyticsDashboardStats> {
    const o = await fetchOverview(params);
    const change = (key: keyof OverviewTotals) =>
      o.previous ? percentChange(o.current[key], o.previous[key]) : undefined;
    return {
      totalRevenue: o.current.revenue,
      totalRevenueChange: change('revenue'),
      totalSales: o.current.orders,
      totalSalesChange: change('orders'),
      totalCustomers: o.current.customers,
      totalCustomersChange: change('customers'),
      lowStockItems: o.low_stock,
      pendingPurchases: o.pending_purchases,
      todaySales: o.today.orders,
      todayRevenue: o.today.revenue,
    };
  },

  async getRevenueTrend(
    params?: OverviewParams & { period?: 'week' | 'month' | 'quarter' | 'year' | 'custom' },
  ): Promise<RevenueDataPoint[]> {
    const days = { week: 7, month: 30, quarter: 90, year: 365, custom: 30 }[params?.period ?? 'month'];
    const o = await fetchOverview({
      startDate: params?.startDate ?? daysAgo(days - 1),
      endDate: params?.endDate,
      branchId: params?.branchId,
    });
    return o.trend.map(({ date, revenue, expenses, profit }) => ({ date, revenue, expenses, profit }));
  },

  async getBranchPerformance(params?: OverviewParams): Promise<BranchPerformance[]> {
    const o = await fetchOverview(params);
    const { availableBranches } = useBusinessStore.getState();
    return o.branches.map((b) => ({
      branchId: b.branch_id,
      branchName: availableBranches.find((x) => x.uuid === b.branch_id)?.name ?? 'Other branch',
      revenue: b.revenue,
      sales: b.orders,
      customers: 0,
    }));
  },

  // ─── Advanced Analytics ──────────────────────────────────────────────────────

  async getSalesAnalysis(filters?: Partial<AnalyticsFilters>): Promise<SalesAnalysisResult> {
    const res = await apiClient.get<ApiResponse<SalesAnalysisResult>>(
      API_ROUTES.ANALYTICS.SALES_ANALYSIS,
      { params: buildDateParams(filters) },
    );
    return res.data.data;
  },

  async getInventoryAnalysis(filters?: Partial<AnalyticsFilters>): Promise<InventoryAnalysisResult> {
    const res = await apiClient.get<ApiResponse<InventoryAnalysisResult>>(
      API_ROUTES.ANALYTICS.INVENTORY_ANALYSIS,
      { params: { branch_id: filters?.branchId } },
    );
    return res.data.data;
  },

  async getCustomerAnalysis(filters?: Partial<AnalyticsFilters>): Promise<CustomerAnalysisResult> {
    const res = await apiClient.get<ApiResponse<CustomerAnalysisResult>>(
      API_ROUTES.ANALYTICS.CUSTOMER_ANALYSIS,
      { params: buildDateParams(filters) },
    );
    return res.data.data;
  },

  async getProfitAnalysis(filters?: Partial<AnalyticsFilters>): Promise<ProfitAnalysisResult> {
    const res = await apiClient.get<ApiResponse<ProfitAnalysisResult>>(
      API_ROUTES.ANALYTICS.PROFIT_ANALYSIS,
      { params: buildDateParams(filters) },
    );
    return res.data.data;
  },

  async getSupplierAnalysis(filters?: Partial<AnalyticsFilters>): Promise<SupplierAnalysisResult> {
    const res = await apiClient.get<ApiResponse<SupplierAnalysisResult>>(
      API_ROUTES.ANALYTICS.SUPPLIER_ANALYSIS,
      { params: buildDateParams(filters) },
    );
    return res.data.data;
  },

  async getBasketAnalysis(filters?: Partial<AnalyticsFilters>): Promise<BasketAnalysisResult> {
    const res = await apiClient.get<ApiResponse<BasketAnalysisResult>>(
      API_ROUTES.ANALYTICS.BASKET_ANALYSIS,
      { params: buildDateParams(filters) },
    );
    return res.data.data;
  },

  async getTransactionAnalysis(filters?: Partial<AnalyticsFilters>): Promise<TransactionAnalysisResult> {
    const res = await apiClient.get<ApiResponse<TransactionAnalysisResult>>(
      API_ROUTES.ANALYTICS.TRANSACTION_ANALYSIS,
      { params: buildDateParams(filters) },
    );
    return res.data.data;
  },

  async getDiscountAnalysis(filters?: Partial<AnalyticsFilters>): Promise<DiscountAnalysisResult> {
    const res = await apiClient.get<ApiResponse<DiscountAnalysisResult>>(
      API_ROUTES.ANALYTICS.DISCOUNT_ANALYSIS,
      { params: buildDateParams(filters) },
    );
    return res.data.data;
  },

  async getDemandForecast(branchId?: string, productId?: string): Promise<DemandForecastResult> {
    const res = await apiClient.get<ApiResponse<DemandForecastResult>>(
      API_ROUTES.ANALYTICS.DEMAND_FORECAST,
      { params: { branch_id: branchId, product_id: productId } },
    );
    return res.data.data;
  },

  async getTimeAnalysis(filters?: Partial<AnalyticsFilters>): Promise<TimeAnalysisResult> {
    const res = await apiClient.get<ApiResponse<TimeAnalysisResult>>(
      API_ROUTES.ANALYTICS.TIME_ANALYSIS,
      { params: buildDateParams(filters) },
    );
    return res.data.data;
  },

  async getPricingAnalysis(filters?: Partial<AnalyticsFilters>): Promise<PricingAnalysisResult> {
    const res = await apiClient.get<ApiResponse<PricingAnalysisResult>>(
      API_ROUTES.ANALYTICS.PRICING_ANALYSIS,
      { params: buildDateParams(filters) },
    );
    return res.data.data;
  },

  async getTopProducts(limit = 10, filters?: Partial<AnalyticsFilters>): Promise<TopProductItem[]> {
    const res = await apiClient.get<ApiResponse<TopProductItem[]>>(
      API_ROUTES.ANALYTICS.TOP_PRODUCTS,
      { params: { ...buildDateParams(filters), limit } },
    );
    return res.data.data ?? [];
  },
};
