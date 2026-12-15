import apiClient from './apiClient';
import { ApiResponse } from '@/types/api.types';

export type ReportCatalogItem = {
  key: string;
  category: string;
  name: string;
  description: string;
  filters: string[];
};

export type ReportColumn = { key: string; label: string };

export type ReportPreview<T = Record<string, any>> = {
  report: { key: string; name: string; category: string };
  filters: Record<string, any>;
  columns: ReportColumn[];
  rows: T[];
  summary: Record<string, any>;
  pagination: { page: number; limit: number; total: number; pages: number };
};

export type ReportExportFormat = 'csv' | 'xlsx' | 'pdf';

export const reportsService = {
  async getCatalog(): Promise<ReportCatalogItem[]> {
    const res = await apiClient.get<ApiResponse<ReportCatalogItem[]>>('/reports/catalog');
    return (res.data as any)?.data ?? [];
  },

  async preview(reportKey: string, params: Record<string, any>): Promise<ReportPreview> {
    const res = await apiClient.get<ApiResponse<ReportPreview>>(`/reports/${reportKey}/preview`, {
      params,
    });
    return (res.data as any)?.data;
  },

  async export(reportKey: string, format: ReportExportFormat, params: Record<string, any>) {
    const res = await apiClient.get<Blob>(`/reports/${reportKey}/export`, {
      params: { ...params, format },
      responseType: 'blob',
    });

    const cd = res.headers?.['content-disposition'] as string | undefined;
    const filenameMatch = cd?.match(/filename="([^"]+)"/);
    const filename = filenameMatch?.[1] || `${reportKey}.${format}`;

    return { blob: res.data, filename };
  },
};

