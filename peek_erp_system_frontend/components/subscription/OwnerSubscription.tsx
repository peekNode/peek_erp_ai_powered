'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { useMySubscription, useSubscriptionPlans } from '@/hooks/useSubscription';
import { useBusinessStore } from '@/store/business.store';
import { authService } from '@/services/auth.service';
import { useAuthStore } from '@/store/authStore';
import { cancelSubscription, listPayments, resumeSubscription, type Payment, type SubscriptionPlan } from '@/services/subscription.service';
import { PaymentModal } from './PaymentModal';
import { PlanPicker } from './PlanPicker';
import { StateBadge } from './StateBadge';
import { CYCLE_LABEL, errorText, formatDay, formatMoney, stateSentence } from './subscription.utils';

function Usage({ label, used, max }: { label: string; used: number; max: number | null }) {
  const full = max !== null && used >= max;
  return (
    <div>
      <div className="flex justify-between gap-4 text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums">{max === null ? used : `${used} of ${max}`}</span>
      </div>
      {max !== null && (
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className={full ? 'h-full bg-amber-500' : 'h-full bg-primary'} style={{ width: `${Math.min(100, (used / Math.max(max, 1)) * 100)}%` }} />
        </div>
      )}
    </div>
  );
}

function paymentStatus(p: Payment) {
  if (p.review_status === 'pending_review') return 'Being checked';
  if (p.review_status === 'rejected') return `Rejected${p.review_note ? `: ${p.review_note}` : ''}`;
  return { succeeded: 'Paid', pending: 'Not finished', failed: 'Failed', refunded: 'Refunded', cancelled: 'Cancelled', others: 'Other' }[p.payment_status];
}

const METHOD = { bank_transfer: 'Bank transfer', card: 'Card', manual: 'Recorded by PeekERP', wallet: 'Wallet' };

export function OwnerSubscription() {
  const qc = useQueryClient();
  const businessId = useBusinessStore((s) => s.activeBusiness?.uuid) || '';
  const summary = useMySubscription();
  const plans = useSubscriptionPlans();
  const payments = useQuery({ queryKey: ['payments', businessId], queryFn: () => listPayments(businessId), enabled: Boolean(businessId) });
  const [chosen, setChosen] = useState<SubscriptionPlan | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const s = summary.data;

  // Back from Stripe
  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get('status');
    if (!status) return;
    if (status === 'success') toast.success('Thank you. The plan is active as soon as Stripe confirms the payment.');
    else toast.info('The payment was not completed.');
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  // Another plan has other modules: the menu follows without a new login
  const planId = s?.plan?.uuid;
  const features = s?.features.modules;
  useEffect(() => {
    if (!planId) return;
    authService
      .mePermissions()
      .then((permissions) => useAuthStore.getState().updateUser({ permissions }))
      .catch(() => undefined);
  }, [planId, features]);

  const change = useMutation({
    mutationFn: (action: 'cancel' | 'resume') =>
      action === 'cancel' ? cancelSubscription(s?.subscription_uuid as string) : resumeSubscription(s?.subscription_uuid as string),
    onSuccess: async (_, action) => {
      toast.success(action === 'cancel' ? 'The subscription will not be renewed.' : 'The subscription continues.');
      setCancelling(false);
      await qc.invalidateQueries({ queryKey: ['subscription'] });
    },
    onError: (e) => toast.error(errorText(e)),
  });

  if (summary.isLoading) return <div className="glass-card h-40 animate-pulse rounded-2xl" />;
  if (!s) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6 text-sm">
        <p>The subscription could not be loaded.</p>
        <Button className="mt-4" variant="outline" onClick={() => summary.refetch()}>Try again</Button>
      </div>
    );
  }

  const currency = s.currency_code || 'LKR';
  const priceOf = (p: SubscriptionPlan) => Number(p.uuid === s.plan?.uuid ? (s.price ?? p.price) : p.price);
  const currentPlan = (plans.data || []).find((p) => p.uuid === s.plan?.uuid);
  // Own plans and earlier ones are not among the plans below
  const renewHere = currentPlan && !currentPlan.is_public && currentPlan.billing_cycle !== 'custom' && !s.payment_in_review;
  const running = s.state === 'active' || s.state === 'ending_soon';

  return (
    <div className="space-y-8">
      <section className="grid gap-6 rounded-2xl border border-border bg-card p-6 md:grid-cols-[1fr_280px]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-semibold">{s.plan?.name ?? 'Choose a plan'}</h2>
            <StateBadge state={s.state} />
            {s.trial && <span className="text-sm text-muted-foreground">Trial</span>}
          </div>
          {s.plan && s.price ? (
            <p className="text-sm text-muted-foreground">{formatMoney(s.price, currency)} per {CYCLE_LABEL[s.plan.billing_cycle]}</p>
          ) : null}
          <p className="max-w-prose text-sm">{stateSentence(s)}</p>
          {s.payment_in_review && <p className="text-sm font-medium">Your bank transfer is being checked. You will get a message.</p>}
          <div className="flex flex-wrap gap-2 pt-1">
            {renewHere && <Button onClick={() => setChosen(currentPlan)}>Renew</Button>}
            {running && s.cancelled && (
              <Button variant="outline" disabled={change.isPending} onClick={() => change.mutate('resume')}>Take back the cancellation</Button>
            )}
            {running && s.plan && !s.cancelled && (
              <Button variant="ghost" onClick={() => setCancelling(true)}>Cancel subscription</Button>
            )}
          </div>
        </div>
        <div className="space-y-4 md:border-l md:border-border md:pl-6">
          <Usage label="Active users" used={s.usage.users} max={s.plan ? s.limits.max_users : null} />
          <Usage label="Active branches" used={s.usage.branches} max={s.plan ? s.limits.max_branches : null} />
        </div>
      </section>

      <PlanPicker key={planId ?? 'none'} plans={plans.data || []} current={s} onChoose={setChosen} />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Payments</h2>
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>{['Date', 'Period', 'Paid with', 'Status', 'Amount'].map((h) => <th key={h} className="px-4 py-3 font-medium last:text-right">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(payments.data?.payments || []).map((p) => (
                <tr key={p.uuid}>
                  <td className="whitespace-nowrap px-4 py-3">{new Date(p.payment_date).toLocaleDateString('en-GB')}</td>
                  <td className="px-4 py-3">{p.metadata?.period ? `${formatDay(p.metadata.period.from)} to ${formatDay(p.metadata.period.to)}` : '—'}</td>
                  <td className="px-4 py-3">{METHOD[p.payment_method]}</td>
                  <td className="px-4 py-3">{paymentStatus(p)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatMoney(p.amount, currency)}</td>
                </tr>
              ))}
              {!payments.data?.payments?.length && (
                <tr><td colSpan={5} className="px-4 py-6 text-muted-foreground">No payments yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {chosen && <PaymentModal plan={chosen} price={priceOf(chosen)} currency={chosen.uuid === s.plan?.uuid ? currency : 'LKR'} businessId={businessId} onClose={() => setChosen(null)} />}
      <ConfirmActionModal
        open={cancelling}
        onClose={() => setCancelling(false)}
        onConfirm={() => change.mutate('cancel')}
        pending={change.isPending}
        title="Cancel the subscription?"
        description={`Everybody can work until ${formatDay(s.end_date)}. After that day nobody in your business can sign in, and there is no grace period. You can take this back until then.`}
        confirmLabel="Cancel subscription"
        cancelLabel="Keep it"
      />
    </div>
  );
}
