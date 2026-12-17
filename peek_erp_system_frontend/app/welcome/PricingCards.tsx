'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import { CYCLE_LABEL, formatMoney, planFeatures } from '@/components/subscription/subscription.utils';
import { cn } from '@/utils/cn';
import type { OfferedPlan } from './Pricing';

/** The request form listens to this and notes the plan in the message. */
export const PLAN_CHOSEN = 'peek:plan-chosen';

export function PricingCards({ plans }: { plans: OfferedPlan[] }) {
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly');
  const shown = plans
    .filter((p) => p.billing_cycle === cycle || p.billing_cycle === 'custom')
    .sort((a, b) => Number(a.price ?? Infinity) - Number(b.price ?? Infinity));

  return (
    <>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-5">
        <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">Start small and change the plan when your business grows. Days you have paid for are not lost.</p>
        <div className="inline-flex rounded-xl border border-border bg-card p-1" role="group" aria-label="Pay by">
          {(['monthly', 'yearly'] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cycle === c}
              onClick={() => setCycle(c)}
              className={cn('h-10 rounded-lg px-5 text-sm font-bold', cycle === c ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground')}
            >
              {c === 'monthly' ? 'Monthly' : 'Yearly'}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-10 grid gap-5 lg:grid-cols-3">
        {shown.map((p) => {
          const agreed = p.price == null || p.billing_cycle === 'custom';
          const monthly = plans.find((m) => m.name === p.name && m.billing_cycle === 'monthly')?.price;
          const saving = cycle === 'yearly' && !agreed && monthly != null ? Number(monthly) * 12 - Number(p.price) : 0;
          return (
            <div key={p.uuid} className="flex flex-col rounded-2xl border border-border bg-card p-6 sm:p-7">
              <h3 className="font-display text-xl font-bold">{p.name}</h3>
              <p className="mt-4 font-display text-3xl font-bold tracking-tight tabular-nums">
                {agreed ? 'By agreement' : formatMoney(p.price ?? 0, p.currency_code)}
                {!agreed && <span className="text-base font-medium tracking-normal text-muted-foreground"> / {CYCLE_LABEL[p.billing_cycle]}</span>}
              </p>
              {cycle === 'yearly' && (
                <p className="mt-1.5 min-h-5 text-sm font-semibold text-primary">
                  {saving > 0 && `You save ${formatMoney(saving, p.currency_code)} a year`}
                </p>
              )}
              <ul className="mt-6 flex-1 space-y-3 text-[15px] leading-relaxed text-muted-foreground">
                {planFeatures(p).map((f) => (
                  <li key={f} className="flex gap-2.5"><Check className="mt-1 h-4 w-4 shrink-0 text-primary" /> {f}</li>
                ))}
              </ul>
              <a
                href="#application"
                onClick={() => window.dispatchEvent(new CustomEvent(PLAN_CHOSEN, { detail: agreed ? p.name : `${p.name}, ${p.billing_cycle}` }))}
                className="mt-8 inline-flex h-12 items-center justify-center rounded-xl border border-primary px-6 text-sm font-bold text-primary transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {agreed ? 'Talk to us' : `Request ${p.name}`}
              </a>
            </div>
          );
        })}
      </div>
    </>
  );
}
