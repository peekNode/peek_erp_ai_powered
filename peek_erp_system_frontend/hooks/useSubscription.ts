import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { useBusinessStore } from '@/store/business.store';
import { getSubscriptionSummary, listBusinessSubscriptions, listSubscriptionPlans } from '@/services/subscription.service';

const TEN_MINUTES = 10 * 60_000;

/** State of the owner's own business. The server answers only owners and the platform. */
export function useMySubscription() {
  const { isOwner } = useAuth();
  const businessId = useBusinessStore((s) => s.activeBusiness?.uuid);
  return useQuery({
    queryKey: ['subscription', 'summary', businessId],
    queryFn: () => getSubscriptionSummary(businessId as string),
    enabled: isOwner && Boolean(businessId),
    refetchInterval: TEN_MINUTES,
  });
}

/** All businesses with their state, for admins and super admins. */
export function useBusinessSubscriptions() {
  const { isSuperAdmin, isAdmin } = useAuth();
  return useQuery({
    queryKey: ['subscription', 'overview'],
    queryFn: listBusinessSubscriptions,
    enabled: isSuperAdmin || isAdmin,
    refetchInterval: TEN_MINUTES,
  });
}

export const useSubscriptionPlans = (enabled = true) =>
  useQuery({ queryKey: ['subscription', 'plans'], queryFn: listSubscriptionPlans, enabled });
