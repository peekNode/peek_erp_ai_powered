'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import {
  changeSubscription, createSubscription, renewSubscription,
  type BusinessSubscription, type Limits, type SubscriptionPlan,
} from '@/services/subscription.service';
import { errorText, planLimits, stateSentence } from './subscription.utils';

interface Props {
  row: BusinessSubscription;
  plans: SubscriptionPlan[];
  mode: 'renew' | 'change';
  onClose: () => void;
}

const LIMIT_LABEL: Record<keyof Limits, string> = { max_users: 'Users', max_branches: 'Branches', ai_monthly_tokens: 'AI tokens a month' };
const KEYS = Object.keys(LIMIT_LABEL) as (keyof Limits)[];
const asText = (n: number | null) => (n === null ? '' : String(n));
const select = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

/** Super admin only: renew after a payment outside the system, or set plan, price, end and limits. */
export function ManageSubscriptionModal({ row, plans, mode, onClose }: Props) {
  const qc = useQueryClient();
  const usable = plans.filter((p) => p.is_active || p.uuid === row.plan?.uuid);
  const isNew = !row.subscription_uuid;
  const first = usable.find((p) => p.uuid === row.plan?.uuid) ?? usable[0];
  const ownLimits = !isNew && KEYS.some((k) => row.limits[k] !== planLimits(first)[k]);

  const [planId, setPlanId] = useState(first?.uuid ?? '');
  const [price, setPrice] = useState(String((isNew ? first?.price : row.price) ?? 0));
  const [end, setEnd] = useState(mode === 'change' ? (row.end_date ?? '') : '');
  const [own, setOwn] = useState(ownLimits);
  const [limits, setLimits] = useState(() => {
    const from = ownLimits ? row.limits : planLimits(first);
    return { max_users: asText(from.max_users), max_branches: asText(from.max_branches), ai_monthly_tokens: asText(from.ai_monthly_tokens) };
  });
  const [amount, setAmount] = useState(String(row.price ?? 0));
  const [periods, setPeriods] = useState('1');
  const [reference, setReference] = useState('');
  const plan = usable.find((p) => p.uuid === planId);
  const fixedPeriod = row.plan?.billing_cycle !== 'custom';

  const save = useMutation({
    mutationFn: async () => {
      if (mode === 'renew') {
        return renewSubscription(row.subscription_uuid as string, {
          periods: Number(periods) || 1,
          end_date: end || undefined,
          amount: Number(amount) || 0,
          reference: reference || undefined,
        });
      }
      const number = (v: string) => (v.trim() === '' ? null : Number(v));
      const terms = {
        subscription_plan_uuid: planId,
        price_at_subscription: Number(price) || 0,
        end_date: end && end !== row.end_date ? end : undefined,
        limits: own
          ? { max_users: number(limits.max_users), max_branches: number(limits.max_branches), ai_monthly_tokens: number(limits.ai_monthly_tokens) }
          : ({} as Limits),
      };
      return isNew ? createSubscription(row.business.uuid, terms) : changeSubscription(row.subscription_uuid as string, terms);
    },
    onSuccess: async () => {
      toast.success('Saved');
      await qc.invalidateQueries({ queryKey: ['subscription'] });
      onClose();
    },
    onError: (e) => toast.error(errorText(e)),
  });

  return (
    <Modal open onClose={onClose} title={`${mode === 'renew' ? 'Renew' : isNew ? 'Give a plan' : 'Change'}: ${row.business.name}`} description={stateSentence(row)}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        {mode === 'renew' ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {fixedPeriod && (
                <div className="space-y-1.5">
                  <Label htmlFor="periods">{row.plan?.billing_cycle === 'yearly' ? 'Years' : 'Months'}</Label>
                  <Input id="periods" type="number" min={1} max={60} value={periods} disabled={Boolean(end)}
                    onChange={(e) => { setPeriods(e.target.value); setAmount(String((row.price ?? 0) * (Number(e.target.value) || 1))); }} />
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="end">{fixedPeriod ? 'Or until this day' : 'Until'}</Label>
                <Input id="end" type="date" value={end} required={!fixedPeriod} onChange={(e) => setEnd(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="amount">Amount received ({row.currency_code || 'LKR'})</Label>
                <Input id="amount" type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reference">Reference</Label>
                <Input id="reference" value={reference} maxLength={120} placeholder="Cash, cheque number" onChange={(e) => setReference(e.target.value)} />
              </div>
            </div>
            <p className="text-sm text-muted-foreground">With 0 the time is given without a payment.</p>
          </>
        ) : (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="plan">Plan</Label>
              <select id="plan" className={select} value={planId} onChange={(e) => {
                const next = usable.find((p) => p.uuid === e.target.value);
                setPlanId(e.target.value);
                setPrice(String((next?.uuid === row.plan?.uuid ? row.price : next?.price) ?? 0));
              }}>
                {usable.map((p) => <option key={p.uuid} value={p.uuid}>{p.name}, {p.billing_cycle}{p.is_public ? '' : ' (not offered)'}</option>)}
              </select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="price">Price per period (LKR)</Label>
                <Input id="price" type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="end">Last paid day</Label>
                <Input id="end" type="date" value={end} required={plan?.billing_cycle === 'custom'} onChange={(e) => setEnd(e.target.value)} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} /> Limits agreed with this business
            </label>
            {own && (
              <div className="grid gap-4 sm:grid-cols-3">
                {KEYS.map((k) => (
                  <div key={k} className="space-y-1.5">
                    <Label htmlFor={k}>{LIMIT_LABEL[k]}</Label>
                    <Input id={k} type="number" min={0} step={1} placeholder="No limit" value={limits[k]} onChange={(e) => setLimits((l) => ({ ...l, [k]: e.target.value }))} />
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={save.isPending || (mode === 'change' && !planId)}>{save.isPending ? 'Saving…' : mode === 'renew' ? 'Renew' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  );
}
