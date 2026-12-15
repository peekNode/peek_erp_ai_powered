import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import { Supplier, SupplierContract } from '@/types/crm.types';
import { ApiResponse } from '@/types/api.types';

export const supplierService = {
  // ── Suppliers ──────────────────────────────────────────────────────────────

  async getSuppliers(params?: Record<string, any>): Promise<Supplier[]> {
    const response = await apiClient.get<ApiResponse<{ suppliers: Supplier[]; meta: unknown }>>(
      API_ROUTES.BUSINESS.SUPPLIERS,
      { params },
    );
    const payload = response.data.data;
    return Array.isArray(payload) ? payload : (payload?.suppliers ?? []);
  },

  async getSupplierByUuid(uuid: string): Promise<Supplier> {
    const response = await apiClient.get<ApiResponse<Supplier>>(
      API_ROUTES.BUSINESS.SUPPLIER_BY_UUID(uuid),
    );
    return response.data.data;
  },

  async createSupplier(data: Partial<Supplier>): Promise<Supplier> {
    const response = await apiClient.post<ApiResponse<Supplier>>(
      API_ROUTES.BUSINESS.SUPPLIERS,
      data,
    );
    return response.data.data;
  },

  async updateSupplier(uuid: string, data: Partial<Supplier>): Promise<Supplier> {
    const response = await apiClient.put<ApiResponse<Supplier>>(
      API_ROUTES.BUSINESS.SUPPLIER_BY_UUID(uuid),
      data,
    );
    return response.data.data;
  },

  async setSupplierStatus(uuid: string, status: 'active' | 'inactive'): Promise<void> {
    await apiClient.put(API_ROUTES.BUSINESS.SUPPLIER_SET_STATUS(uuid), { status });
  },

  async deleteSupplier(uuid: string): Promise<void> {
    await apiClient.delete(API_ROUTES.BUSINESS.SUPPLIER_BY_UUID(uuid));
  },

  // ── Contracts ──────────────────────────────────────────────────────────────

  async getContracts(params?: Record<string, any>): Promise<SupplierContract[]> {
    const response = await apiClient.get<ApiResponse<{ contracts: SupplierContract[]; meta: unknown }>>(
      API_ROUTES.BUSINESS.CONTRACTS,
      { params },
    );
    const payload = response.data.data;
    return Array.isArray(payload) ? payload : (payload?.contracts ?? []);
  },

  async initContract(
    supplierUuid: string,
    data: { start_date: string; end_date: string },
  ): Promise<SupplierContract> {
    const response = await apiClient.post<ApiResponse<SupplierContract>>(
      API_ROUTES.BUSINESS.SUPPLIER_CONTRACTS(supplierUuid),
      data,
    );
    return response.data.data;
  },

  async upgradeContract(
    supplierUuid: string,
    data: { start_date: string; end_date: string },
  ): Promise<SupplierContract> {
    const response = await apiClient.post<ApiResponse<SupplierContract>>(
      API_ROUTES.BUSINESS.SUPPLIER_CONTRACT_UPGRADE(supplierUuid),
      data,
    );
    return response.data.data;
  },

  async cancelContract(supplierUuid: string, cancel_reason: string): Promise<void> {
    await apiClient.put(API_ROUTES.BUSINESS.SUPPLIER_CONTRACT_CANCEL(supplierUuid), {
      cancel_reason,
    });
  },
};
