'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useBusinessSubscriptions, useSubscriptionPlans } from '@/hooks/useSubscription';
import type { BusinessSubscription } from '@/services/subscription.service';
import { ManageSubscriptionModal } from './ManageSubscriptionModal';
import { StateBadge } from './StateBadge';
import { CYCLE_LABEL, formatMoney, stateSentence } from './subscription.utils';

/** Every business with its state, the most urgent first. */
export function BusinessesTab({ canEdit }: { canEdit: boolean }) {
  const rows = useBusinessSubscriptions();
  const plans = useSubscriptionPlans();
  const [open, setOpen] = useState<{ row: BusinessSubscription; mode: 'renew' | 'change' } | null>(null);

  if (rows.isLoading) return <div className="glass-card h-40 animate-pulse rounded-2xl" />;
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card">
      <table className="w-full min-w-[820px] text-sm">
        <thead className="text-left text-muted-foreground">
          <tr>{['Business', 'Plan', 'State', '', ''].map((h, i) => <th key={i} className="px-4 py-3 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border">
          {(rows.data || []).map((b) => (
            <tr key={b.business.uuid} className="align-top">
              <td className="px-4 py-3">
                <p className="font-medium">{b.business.name}</p>
                <p className="text-muted-foreground">{[b.business.phone, b.business.email].filter(Boolean).join(', ')}</p>
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                {b.plan ? (
                  <>
                    <p>{b.plan.name}</p>
                    <p className="text-muted-foreground">{formatMoney(b.price ?? 0, b.currency_code || 'LKR')} / {CYCLE_LABEL[b.plan.billing_cycle]}</p>
                  </>
                ) : '—'}
              </td>
              <td className="px-4 py-3"><StateBadge state={b.state} /></td>
              <td className="max-w-md px-4 py-3 text-muted-foreground">
                {b.state === 'none' ? 'Has not bought a plan yet.' : stateSentence(b)}
              </td>
              <td className="px-4 py-3">
                {canEdit && (
                  <div className="flex justify-end gap-2">
                    {b.subscription_uuid && <Button size="sm" onClick={() => setOpen({ row: b, mode: 'renew' })}>Renew</Button>}
                    <Button size="sm" variant="outline" onClick={() => setOpen({ row: b, mode: 'change' })}>{b.subscription_uuid ? 'Change' : 'Give a plan'}</Button>
                  </div>
                )}
              </td>
            </tr>
          ))}
          {!rows.data?.length && <tr><td colSpan={5} className="px-4 py-6 text-muted-foreground">{rows.isError ? 'The list could not be loaded.' : 'No businesses yet.'}</td></tr>}
        </tbody>
      </table>
      {open && <ManageSubscriptionModal {...open} plans={plans.data || []} onClose={() => setOpen(null)} />}
    </div>
  );
}
