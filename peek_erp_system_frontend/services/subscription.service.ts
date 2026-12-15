import apiClient from './apiClient';

export type SubscriptionPlan = {
  uuid: string;
  name: string;
  description?: string | null;
  price: string | number;
  plan_type?: 'free' | 'trial' | 'paid' | 'enterprise';
  billing_cycle: 'monthly' | 'yearly' | 'custom';
  trial_days?: number;
  grace_period_days?: number;
  is_active: boolean;
  is_public?: boolean;
  version?: number;
};

export type Subscription = {
  uuid: string;
  business_id: string;
  subscription_plan_uuid: string;
  status: 'trialing' | 'active' | 'past_due' | 'cancelled' | 'expired' | 'suspended';
  start_date: string;
  end_date?: string | null;
  next_billing_date?: string | null;
  currency_code: string;
  price_at_subscription: string | number;
  plan?: SubscriptionPlan & { max_branches?: number | null; max_users?: number | null };
};

export type Payment = {
  uuid: string;
  business_id: string;
  subscription_uuid: string;
  amount: string | number;
  payment_method: 'card' | 'bank_transfer' | 'wallet' | 'manual';
  payment_provider: string;
  payment_status: 'pending' | 'succeeded' | 'failed' | 'refunded' | 'cancelled' | 'others';
  payment_date: string;
  receipt_url?: string | null;
  review_status?: 'not_required' | 'pending_review' | 'approved' | 'rejected';
  bank_reference?: string | null;
  payer_name?: string | null;
  review_note?: string | null;
};

export async function listSubscriptionPlans() {
  const res = await apiClient.get('/subscription-plans');
  const data = (res.data as any)?.data;
  const list = Array.isArray(data) ? data : (data?.plans ?? data?.data ?? []);
  return (Array.isArray(list) ? list : []) as SubscriptionPlan[];
}

export async function createSubscriptionPlan(payload: Partial<SubscriptionPlan> & {
  name: string;
  plan_type: 'free' | 'trial' | 'paid' | 'enterprise';
  billing_cycle: 'monthly' | 'yearly' | 'custom';
}) {
  const res = await apiClient.post('/subscription-plans', payload);
  return (res.data as any)?.data as SubscriptionPlan;
}

export async function updateSubscriptionPlan(uuid: string, patch: Partial<SubscriptionPlan>) {
  const res = await apiClient.patch(`/subscription-plans/${uuid}`, patch);
  return (res.data as any)?.data as SubscriptionPlan;
}

export async function deleteSubscriptionPlan(uuid: string) {
  const res = await apiClient.delete(`/subscription-plans/${uuid}`);
  return (res.data as any)?.data as { uuid: string; message?: string };
}

export async function getActiveSubscription(businessId: string) {
  const res = await apiClient.get('/subscriptions/active', { params: { business_id: businessId } });
  return (res.data as any)?.data as Subscription;
}

export async function listPayments(businessId: string) {
  const res = await apiClient.get('/payments', { params: { business_id: businessId } });
  return (res.data as any)?.data as { payments: Payment[] };
}

export async function createStripeCheckoutSession(payload: {
  business_id: string;
  subscription_plan_uuid: string;
  currency_code?: string;
  success_url?: string;
  cancel_url?: string;
}) {
  const res = await apiClient.post('/stripe/checkout', payload);
  return (res.data as any)?.data as {
    url: string;
    session_id: string;
    subscription_uuid: string;
    payment_uuid: string;
  };
}

export async function submitBankTransfer(form: FormData) {
  const res = await apiClient.post('/bank-transfer/submit', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return (res.data as any)?.data as { payment: Payment; subscription: Subscription };
}

export async function adminListBankTransfers(status: 'pending_review' | 'approved' | 'rejected' = 'pending_review') {
  const res = await apiClient.get('/bank-transfer/admin/submissions', { params: { status } });
  return (res.data as any)?.data as Payment[];
}

/** Opens the uploaded receipt in a new tab (other file types than pictures and PDFs download). */
export async function adminOpenBankTransferReceipt(uuid: string) {
  const tab = window.open('', '_blank');
  try {
    const res = await apiClient.get(`/bank-transfer/admin/submissions/${uuid}/receipt`, { responseType: 'blob' });
    const blob = res.data as Blob;
    const url = URL.createObjectURL(blob);
    if (tab && /^(image\/(png|jpeg|webp|gif)|application\/pdf)$/.test(blob.type)) {
      tab.location.href = url;
    } else {
      tab?.close();
      const a = document.createElement('a');
      a.href = url;
      a.download = 'receipt';
      a.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    tab?.close();
    throw e;
  }
}

export async function adminApproveBankTransfer(uuid: string, review_note?: string) {
  const res = await apiClient.post(`/bank-transfer/admin/submissions/${uuid}/approve`, { review_note });
  return (res.data as any)?.data as { payment: Payment; subscription: Subscription };
}

export async function adminRejectBankTransfer(uuid: string, review_note?: string) {
  const res = await apiClient.post(`/bank-transfer/admin/submissions/${uuid}/reject`, { review_note });
  return (res.data as any)?.data as Payment;
}

