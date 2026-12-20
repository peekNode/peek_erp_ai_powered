import apiClient from './apiClient';

export interface CustomerDisplayPublicConfig {
  branch_uuid: string;
  enabled: boolean;
  branding_image_url: string | null;
  carousel_interval_ms: number;
  promotions: { uuid: string; image_url: string; sort_order: number }[];
}

export interface CustomerDisplayAdminPromotion {
  uuid: string;
  branch_uuid: string;
  image_url: string;
  is_active: boolean;
  sort_order: number;
  created_at?: string;
}

export interface CustomerDisplayAdminConfig {
  uuid: string;
  branch_uuid: string;
  enabled: boolean;
  branding_image_url: string | null;
  carousel_interval_ms: number;
}

export async function getCustomerDisplayPublicConfig(
  token: string,
): Promise<CustomerDisplayPublicConfig> {
  const res = await fetch(`/api/v1/customer-display/public/config?token=${encodeURIComponent(token)}`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.message || 'Failed to load customer display config');
  }
  return json.data as CustomerDisplayPublicConfig;
}

/** Whether the branch uses a customer display (Settings > Customer Display). */
export async function getCustomerDisplayStatus(branchUuid: string): Promise<{ enabled: boolean }> {
  const res = await apiClient.get(`/customer-display/branch/${branchUuid}/status`);
  return res.data.data;
}

export async function pairCustomerDisplay(branchUuid: string): Promise<{
  pairing_token: string;
  customer_display_url: string;
  expires_in: number;
}> {
  const res = await apiClient.post(`/customer-display/branch/${branchUuid}/pair`);
  return res.data.data;
}

export async function getCustomerDisplayBranchAdmin(branchUuid: string): Promise<{
  config: CustomerDisplayAdminConfig | null;
  promotions: CustomerDisplayAdminPromotion[];
}> {
  const res = await apiClient.get(`/customer-display/branch/${branchUuid}`);
  return res.data.data;
}

export async function setCustomerDisplayEnabled(branchUuid: string, enabled: boolean) {
  const res = await apiClient.patch(`/customer-display/branch/${branchUuid}/enabled`, { enabled });
  return res.data.data as CustomerDisplayAdminConfig;
}

export async function setCustomerDisplayInterval(branchUuid: string, carousel_interval_ms: number) {
  const res = await apiClient.patch(`/customer-display/branch/${branchUuid}/interval`, {
    carousel_interval_ms,
  });
  return res.data.data as CustomerDisplayAdminConfig;
}

export async function uploadCustomerDisplayBranding(branchUuid: string, file: File) {
  const form = new FormData();
  form.append('image', file);
  const res = await apiClient.post(`/customer-display/branch/${branchUuid}/branding-image`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data.data as { config: CustomerDisplayAdminConfig };
}

export async function uploadCustomerDisplayPromotion(branchUuid: string, file: File) {
  const form = new FormData();
  form.append('image', file);
  const res = await apiClient.post(`/customer-display/branch/${branchUuid}/promotions`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data.data as CustomerDisplayAdminPromotion;
}

export async function updateCustomerDisplayPromotion(uuid: string, patch: Partial<{
  is_active: boolean;
  sort_order: number;
}>) {
  const res = await apiClient.patch(`/customer-display/promotions/${uuid}`, patch);
  return res.data.data as CustomerDisplayAdminPromotion;
}

export async function deleteCustomerDisplayPromotion(uuid: string) {
  const res = await apiClient.delete(`/customer-display/promotions/${uuid}`);
  return res.data.data as { ok: true };
}

