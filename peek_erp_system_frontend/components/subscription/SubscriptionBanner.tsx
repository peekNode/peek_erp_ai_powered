'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, X } from 'lucide-react';
import { cn } from '@/utils/cn';
import { ROUTES } from '@/constants/routes';
import { useBusinessSubscriptions, useMySubscription } from '@/hooks/useSubscription';
import { stateSentence } from './subscription.utils';

/**
 * On every page while a subscription is about to end or has ended. Only for owners, admins and
 * super admins; other staff never see it. Only the early warning can be closed.
 */
export function SubscriptionBanner() {
  const mine = useMySubscription().data;
  const all = useBusinessSubscriptions().data;
  const [closed, setClosed] = useState('');

  let text = '';
  let urgent = false;
  let action = '';

  if (mine) {
    if (mine.state === 'active') return null;
    urgent = mine.state === 'grace' || mine.state === 'blocked';
    text = stateSentence(mine);
    if (mine.payment_in_review) text += ' Your bank transfer is being checked.';
    action = mine.state === 'none' ? 'Choose a plan' : mine.payment_in_review ? 'Details' : 'Renew now';
  } else if (all) {
    const count = (state: string) => all.filter((b) => b.state === state).length;
    const [blocked, grace, ending] = ['blocked', 'grace', 'ending_soon'].map(count);
    // Blocked businesses stay in the list; they are no news every day
    if (!grace && !ending) return null;
    urgent = grace > 0;
    text = `Subscriptions: ${[
      grace && `${grace} in the grace period`,
      ending && `${ending} ending soon`,
      blocked && `${blocked} blocked`,
    ].filter(Boolean).join(', ')}.`;
    action = 'Show';
  }
  if (!text || (!urgent && closed === text)) return null;

  return (
    <div
      role={urgent ? 'alert' : 'status'}
      className={cn(
        'relative z-10 flex items-center gap-3 px-4 py-2.5 text-sm sm:px-6',
        urgent ? 'bg-red-600 text-white' : 'bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100',
      )}
    >
      <AlertTriangle className="h-4 w-4 shrink-0" />
      <p className="min-w-0 flex-1">{text}</p>
      <Link href={ROUTES.SYSTEM.SUBSCRIPTIONS} className="shrink-0 font-semibold underline underline-offset-4">
        {action}
      </Link>
      {!urgent && (
        <button type="button" onClick={() => setClosed(text)} aria-label="Close" className="shrink-0 rounded p-1 hover:bg-black/10">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
