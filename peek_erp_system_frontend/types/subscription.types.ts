export interface SubscriptionPlan {
  id: string;
  uuid: string;
  name: string;
  slug: string;
  description?: string;
  price: number;
  currency: string;
  billingCycle: 'MONTHLY' | 'YEARLY' | 'ONCE';
  trialDays: number;
  features: string[];
  maxBranches: number;
  maxUsers: number;
  isActive: boolean;
  createdAt: string;
}

export interface Subscription {
  id: string;
  uuid: string;
  businessId: string;
  planId: string;
  plan?: SubscriptionPlan;
  status: 'ACTIVE' | 'TRIALING' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED';
  startDate: string;
  endDate: string;
  trialEndDate?: string;
  cancelledAt?: string;
  createdAt: string;
}

export interface Payment {
  id: string;
  uuid: string;
  businessId: string;
  subscriptionId: string;
  amount: number;
  currency: string;
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED';
  paymentMethod: string;
  transactionId?: string;
  paidAt?: string;
  createdAt: string;
}

export interface Card {
  id: string;
  uuid: string;
  businessId: string;
  last4: string;
  brand: string;
  expMonth: number;
  expYear: number;
  isDefault: boolean;
  createdAt: string;
}
