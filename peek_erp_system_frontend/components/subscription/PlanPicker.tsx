'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';
import type { SubscriptionPlan, SubscriptionSummary } from '@/services/subscription.service';
import { CYCLE_LABEL, formatMoney, planFeatures } from './subscription.utils';

interface Props {
  plans: SubscriptionPlan[];
  current?: SubscriptionSummary;
  onChoose: (plan: SubscriptionPlan) => void;
}

export function PlanPicker({ plans, current, onChoose }: Props) {
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>(current?.plan?.billing_cycle === 'yearly' ? 'yearly' : 'monthly');
  const offered = plans
    .filter((p) => p.is_active && p.is_public && (p.billing_cycle === cycle || p.billing_cycle === 'custom'))
    .sort((a, b) => Number(a.price ?? Infinity) - Number(b.price ?? Infinity));
  const monthlyPrice = (name: string) => plans.find((p) => p.is_public && p.name === name && p.billing_cycle === 'monthly')?.price;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Plans</h2>
        <div className="inline-flex rounded-lg border border-border bg-muted/40 p-1" role="group" aria-label="Pay by">
          {(['monthly', 'yearly'] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cycle === c}
              onClick={() => setCycle(c)}
              className={cn('rounded-md px-4 py-1.5 text-sm font-medium', cycle === c ? 'bg-background shadow-sm' : 'text-muted-foreground')}
            >
              {c === 'monthly' ? 'Monthly' : 'Yearly'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {offered.map((p) => {
          const isCurrent = current?.plan?.uuid === p.uuid;
          const onRequest = p.price == null || p.billing_cycle === 'custom';
          const perMonth = monthlyPrice(p.name);
          const saving = cycle === 'yearly' && perMonth != null && p.price != null ? Number(perMonth) * 12 - Number(p.price) : 0;
          return (
            <div key={p.uuid} className={cn('flex flex-col rounded-2xl border bg-card p-6', isCurrent ? 'border-primary' : 'border-border')}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">{p.name}</h3>
                {isCurrent && <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">Your plan</span>}
              </div>
              <p className="mt-3 text-2xl font-semibold tabular-nums">
                {onRequest ? 'By agreement' : formatMoney(p.price ?? 0, 'LKR')}
                {!onRequest && <span className="text-sm font-normal text-muted-foreground"> / {CYCLE_LABEL[p.billing_cycle]}</span>}
              </p>
              <p className="mt-1 min-h-5 text-sm text-muted-foreground">
                {saving > 0 ? `${formatMoney(saving, 'LKR')} less than paying monthly` : ''}
              </p>
              <ul className="mt-4 flex-1 space-y-2 text-sm">
                {planFeatures(p).map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> {f}
                  </li>
                ))}
              </ul>
              {onRequest ? (
                <p className="mt-6 text-sm text-muted-foreground">Contact PeekERP for a plan that fits your business.</p>
              ) : (
                <Button className="mt-6" variant={isCurrent ? 'default' : 'outline'} disabled={current?.payment_in_review} onClick={() => onChoose(p)}>
                  {isCurrent ? 'Renew' : `Choose ${p.name}`}
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
