import apiClient from './apiClient';

const URL = '/contact-requests';

export type RequestType = 'demo' | 'application';
export type RequestStatus = 'new' | 'contacted' | 'closed';

export interface ContactRequest {
  uuid: string;
  request_type: RequestType;
  name: string;
  business_name: string;
  email: string;
  phone: string;
  business_type?: string | null;
  branch_count?: number | null;
  message?: string | null;
  status: RequestStatus;
  note?: string | null;
  created_at: string;
}

export const contactService = {
  /** From the public page. Not through apiClient: visitors have no session to renew. */
  async send(data: Record<string, unknown>) {
    const failed = 'Your request could not be sent. Please try again.';
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || '/api/v1'}${URL}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }).catch(() => null);
    if (!res?.ok) throw new Error((res && (await res.json().catch(() => null))?.message) || failed);
  },

  async list(params: { page: number; limit: number; status?: RequestStatus }): Promise<{
    requests: ContactRequest[];
    open: number;
    meta: { total: number };
  }> {
    return (await apiClient.get(URL, { params })).data.data;
  },

  update: (uuid: string, data: { status: RequestStatus; note?: string | null }) =>
    apiClient.patch(`${URL}/${uuid}`, data),
};
