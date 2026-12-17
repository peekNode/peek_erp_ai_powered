'use client';

import Link from 'next/link';
import { ROUTES } from '@/constants/routes';
import { useBusinessSubscriptions } from '@/hooks/useSubscription';
import { StateBadge } from './StateBadge';
import { needsAttention, stateSentence } from './subscription.utils';

/** Platform dashboard: whose subscription is ending or has ended. */
export function BusinessesNeedingAttention() {
  const rows = (useBusinessSubscriptions().data || []).filter(needsAttention);
  if (!rows.length) return null;
  return (
    <section className="glass-card rounded-2xl border-border/40 p-5">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 className="font-semibold">Subscriptions that need attention</h2>
        <Link href={ROUTES.SYSTEM.SUBSCRIPTIONS} className="text-sm font-medium text-primary hover:underline">
          All subscriptions
        </Link>
      </div>
      <ul className="divide-y divide-border/60">
        {rows.slice(0, 8).map((b) => (
          <li key={b.business.uuid} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
            <span className="font-medium">{b.business.name}</span>
            <StateBadge state={b.state} />
            <span className="basis-full text-muted-foreground lg:basis-0 lg:flex-1">{stateSentence(b)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
