import type { AccessState, BusinessSubscription, Limits, SubscriptionAccess, SubscriptionPlan } from '@/services/subscription.service';

export const formatMoney = (amount: string | number, currency: string) =>
  `${currency} ${Number(amount).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

/** Days come as YYYY-MM-DD and mean the day in Sri Lanka, so no time zone may move them. */
export const formatDay = (day: string | null | undefined) =>
  day
    ? new Date(`${day.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    : '—';

export const daysText = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

export const CYCLE_LABEL = { monthly: 'month', yearly: 'year', custom: 'agreed period' } as const;

export const STATE: Record<AccessState, { label: string; badge: string }> = {
  active: { label: 'Active', badge: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  ending_soon: { label: 'Ending soon', badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-400' },
  grace: { label: 'Grace period', badge: 'bg-red-500/10 text-red-700 dark:text-red-400' },
  blocked: { label: 'Blocked', badge: 'bg-red-600 text-white' },
  none: { label: 'No subscription', badge: 'bg-muted text-muted-foreground' },
};

/** One sentence on where a subscription stands. */
export function stateSentence(s: SubscriptionAccess): string {
  const last = formatDay(s.end_date);
  switch (s.state) {
    case 'none':
      return 'No plan chosen yet. Sales, stock and the other modules open as soon as a payment is confirmed.';
    case 'ending_soon': {
      const when = s.days_left === 0 ? 'ends today' : `ends in ${daysText(s.days_left ?? 0)}, on ${last}`;
      return s.cancelled
        ? `The subscription was cancelled and ${when}. Nobody in the business can sign in after that.`
        : `The subscription ${when}.`;
    }
    case 'grace':
      return `The subscription ended on ${last}. ${
        s.grace_days_left === 0 ? 'Today is the last day' : `${daysText(s.grace_days_left ?? 0)} left`
      } before nobody in the business can sign in any more (grace period until ${formatDay(s.grace_ends_on)}).`;
    case 'blocked':
      return `Ended on ${last}. Nobody in the business can sign in.`;
    default:
      if (!s.end_date) return 'Runs without an end date.';
      return s.cancelled ? `Cancelled. It can be used until ${last}.` : `Paid until ${last}.`;
  }
}

export const needsAttention = (b: BusinessSubscription) => ['ending_soon', 'grace', 'blocked'].includes(b.state);

const tokens = (n: number) => (n >= 1_000_000 ? `${n / 1_000_000} million` : n.toLocaleString('en-US'));

const REPORTS = { basic: 'Basic reports', advanced: 'All reports', dedicated: 'All reports, and reports made for you' };
const SUPPORT = { standard: 'Standard support', priority: 'Priority support', dedicated: 'Dedicated support' };

export function planFeatures(plan: SubscriptionPlan): string[] {
  const f = plan.feature_config ?? {};
  const count = (n: number | null | undefined, one: string, many: string) =>
    n == null ? `${many[0].toUpperCase()}${many.slice(1)} as agreed` : n === 1 ? `1 ${one}` : `Up to ${n} ${many}`;
  return [
    count(plan.max_users, 'user', 'users'),
    count(plan.max_branches, 'branch', 'branches'),
    f.modules === 'core' ? 'Core modules, without hire purchase and analytics' : 'All modules, with hire purchase and analytics',
    f.ai_monthly_tokens == null ? 'AI assistant, usage as agreed' : `AI assistant, ${tokens(f.ai_monthly_tokens)} tokens a month`,
    REPORTS[f.reports ?? 'advanced'],
    SUPPORT[f.support ?? 'standard'],
  ];
}

export const planLimits = (plan?: SubscriptionPlan): Limits => ({
  max_users: plan?.max_users ?? null,
  max_branches: plan?.max_branches ?? null,
  ai_monthly_tokens: plan?.feature_config?.ai_monthly_tokens ?? null,
});

export function errorText(error: unknown, fallback = 'That did not work. Please try again.') {
  const data = (error as { response?: { data?: { message?: string; error?: { message?: string } } } })?.response?.data;
  return data?.message ?? data?.error?.message ?? fallback;
}
