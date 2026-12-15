import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import { Customer } from '@/types/crm.types';
import { ApiResponse } from '@/types/api.types';

export const customerService = {
  /**
   * Without page/limit this returns every customer: the API pages at 100 at most, and the
   * directory searches, sorts and totals in the browser.
   */
  async getCustomers(params?: Record<string, any>): Promise<Customer[]> {
    const fetchPage = async (p?: Record<string, any>) => {
      const response = await apiClient.get<
        ApiResponse<{ customers: Customer[]; meta?: { total: number } }>
      >(API_ROUTES.BUSINESS.CUSTOMERS, { params: p });
      const payload = response.data.data;
      const list = Array.isArray(payload) ? payload : (payload?.customers ?? []);
      return { list, total: Array.isArray(payload) ? list.length : (payload?.meta?.total ?? list.length) };
    };

    if (params?.page !== undefined || params?.limit !== undefined) {
      return (await fetchPage(params)).list;
    }
    const all: Customer[] = [];
    for (let page = 1; ; page++) {
      const { list, total } = await fetchPage({ ...params, page, limit: 100 });
      all.push(...list);
      if (!list.length || all.length >= total) return all;
    }
  },

  async getCustomerByUuid(uuid: string): Promise<Customer> {
    const response = await apiClient.get<ApiResponse<Customer>>(API_ROUTES.BUSINESS.CUSTOMER_BY_UUID(uuid));
    return response.data.data;
  },

  async createCustomer(data: Partial<Customer>): Promise<Customer> {
    const response = await apiClient.post<ApiResponse<Customer>>(API_ROUTES.BUSINESS.CUSTOMERS, data);
    return response.data.data;
  },

  async updateCustomer(uuid: string, data: Partial<Customer>): Promise<Customer> {
    const response = await apiClient.put<ApiResponse<Customer>>(API_ROUTES.BUSINESS.CUSTOMER_BY_UUID(uuid), data);
    return response.data.data;
  },

  async deleteCustomer(uuid: string): Promise<void> {
    await apiClient.delete(API_ROUTES.BUSINESS.CUSTOMER_BY_UUID(uuid));
  },
};
