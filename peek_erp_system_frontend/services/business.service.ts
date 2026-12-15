import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import { Business, Branch } from '@/types/business.types';
import { ApiResponse } from '@/types/api.types';

/** Maps backend snake_case business to frontend camelCase Business */
function mapBusiness(raw: any): Business {
  return {
    uuid: raw.uuid,
    id: raw.uuid,
    name: raw.name,
    slug: raw.slug,
    legalName: raw.legal_name,
    registrationNumber: raw.registration_number,
    taxId: raw.tax_id,
    industryType: raw.industry_type,
    defaultCurrency: raw.default_currency,
    logoUrl: raw.logo_url,
    website: raw.website,
    phone: raw.phone,
    email: raw.email,
    address: raw.address_line_1 || raw.address,
    city: raw.city,
    country: raw.country,
    status: ((raw.status || 'active').toUpperCase()) as Business['status'],
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  };
}

/** Maps backend snake_case branch to frontend camelCase Branch */
function mapBranch(raw: any): Branch {
  return {
    uuid: raw.uuid,
    id: raw.uuid,
    businessId: raw.business_uuid || raw.businessId,
    name: raw.name,
    code: raw.branch_code || raw.code,
    isMain: raw.is_head_office ?? raw.is_main ?? raw.isMain ?? false,
    address: raw.address_line_1 || raw.address,
    city: raw.city,
    country: raw.country,
    phone: raw.phone,
    email: raw.email,
    status: ((raw.status || 'active').toUpperCase()) as Branch['status'],
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  };
}

function isBusinessSnakeCasePayload(data: Record<string, unknown>): boolean {
  return (
    'legal_name' in data ||
    'default_currency' in data ||
    'registration_number' in data ||
    'tax_id' in data ||
    'industry_type' in data ||
    'address_line_1' in data
  );
}

/** Maps Business form (camelCase) to API patch body */
function mapBusinessFormToApi(data: Partial<Business>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (data.name !== undefined) out.name = data.name;
  if (data.legalName !== undefined) out.legal_name = data.legalName;
  if (data.registrationNumber !== undefined) out.registration_number = data.registrationNumber;
  if (data.taxId !== undefined) out.tax_id = data.taxId;
  if (data.industryType !== undefined) out.industry_type = data.industryType;
  if (data.defaultCurrency !== undefined) out.default_currency = data.defaultCurrency;
  if (data.website !== undefined) out.website = data.website;
  if (data.phone !== undefined) out.phone = data.phone;
  if (data.email !== undefined) out.email = data.email;
  if (data.address !== undefined) out.address_line_1 = data.address;
  if (data.city !== undefined) out.city = data.city;
  if (data.country !== undefined) out.country = data.country;
  return out;
}

export const businessService = {
  // ─── Businesses ───────────────────────────────────────────────────────────

  async getBusinesses(): Promise<Business[]> {
    const response = await apiClient.get<ApiResponse<any>>(API_ROUTES.BUSINESS.BASE);
    const raw = response.data.data;
    const list = Array.isArray(raw) ? raw : (raw?.businesses ?? raw?.data ?? []);
    return list.map(mapBusiness);
  },

  async createBusiness(data: {
    name: string;
    legal_name?: string;
    registration_number?: string;
    tax_id?: string;
    industry_type?: string;
    default_currency?: string;
    financial_year_start?: string;
    website?: string;
    phone?: string;
    email?: string;
    address_line_1?: string;
    address_line_2?: string;
    city?: string;
    state?: string;
    country?: string;
    postal_code?: string;
  }): Promise<Business> {
    const response = await apiClient.post<ApiResponse<any>>(API_ROUTES.BUSINESS.BASE, data);
    return mapBusiness(response.data.data);
  },

  async updateBusiness(
    uuid: string,
    data: Partial<Business> | Record<string, unknown>,
  ): Promise<Business> {
    const raw = data as Record<string, unknown>;
    const payload = isBusinessSnakeCasePayload(raw)
      ? raw
      : mapBusinessFormToApi(data as Partial<Business>);
    const response = await apiClient.patch<ApiResponse<any>>(`${API_ROUTES.BUSINESS.BASE}/${uuid}`, payload);
    return mapBusiness(response.data.data);
  },

  async deleteBusiness(uuid: string): Promise<void> {
    await apiClient.delete(`${API_ROUTES.BUSINESS.BASE}/${uuid}`);
  },

  // ─── Branches ─────────────────────────────────────────────────────────────

  async getBranches(businessUuid?: string): Promise<Branch[]> {
    const url = businessUuid
      ? `${API_ROUTES.BUSINESS.BRANCHES}?business_uuid=${businessUuid}`
      : API_ROUTES.BUSINESS.BRANCHES;
    const response = await apiClient.get<ApiResponse<any>>(url);
    const raw = response.data.data;
    const list = Array.isArray(raw) ? raw : (raw?.branches ?? raw?.data ?? []);
    return list.map(mapBranch);
  },

  async getBranchByUuid(uuid: string): Promise<Branch> {
    const response = await apiClient.get<ApiResponse<any>>(API_ROUTES.BUSINESS.BRANCH_BY_UUID(uuid));
    return mapBranch(response.data.data);
  },

  async createBranch(data: {
    business_uuid: string;
    name: string;
    branch_code?: string;
    branch_type?: 'main_branch' | 'sub_branch' | 'warehouse' | 'others';
    is_head_office?: boolean;
    phone?: string;
    email?: string;
    timezone?: string;
    address_line_1: string;
    address_line_2?: string;
    city: string;
    state?: string;
    country: string;
    postal_code?: string;
    status?: 'active' | 'inactive';
  }): Promise<Branch> {
    const response = await apiClient.post<ApiResponse<any>>(API_ROUTES.BUSINESS.BRANCHES, data);
    return mapBranch(response.data.data);
  },

  async updateBranch(uuid: string, data: {
    name?: string;
    branch_type?: 'main_branch' | 'sub_branch' | 'warehouse' | 'others';
    is_head_office?: boolean;
    phone?: string;
    email?: string;
    timezone?: string;
    address_line_1?: string;
    address_line_2?: string;
    city?: string;
    state?: string;
    country?: string;
    postal_code?: string;
    status?: 'active' | 'inactive';
  }): Promise<Branch> {
    const response = await apiClient.patch<ApiResponse<any>>(API_ROUTES.BUSINESS.BRANCH_BY_UUID(uuid), data);
    return mapBranch(response.data.data);
  },

  async deleteBranch(uuid: string): Promise<void> {
    await apiClient.delete(API_ROUTES.BUSINESS.BRANCH_BY_UUID(uuid));
  },
};
