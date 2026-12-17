'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { Input, Label } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useSubscriptionPlans } from '@/hooks/useSubscription';
import { createSubscriptionPlan, deleteSubscriptionPlan, updateSubscriptionPlan, type PlanFeatures, type SubscriptionPlan } from '@/services/subscription.service';
import { errorText, formatMoney, planFeatures } from './subscription.utils';

const select = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

function PlanForm({ plan, onClose }: { plan: SubscriptionPlan | null; onClose: () => void }) {
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (form: FormData) => {
      const text = (k: string) => String(form.get(k) ?? '').trim();
      const limit = (k: string) => (text(k) === '' ? null : Number(text(k)));
      const body = {
        name: text('name'),
        description: text('description') || null,
        plan_type: text('plan_type') as NonNullable<SubscriptionPlan['plan_type']>,
        billing_cycle: text('billing_cycle') as SubscriptionPlan['billing_cycle'],
        price: limit('price'),
        trial_days: Number(text('trial_days') || 0),
        grace_period_days: Number(text('grace_period_days') || 0),
        max_users: limit('max_users'),
        max_branches: limit('max_branches'),
        feature_config: {
          ...(plan?.feature_config ?? {}),
          modules: text('modules'),
          reports: text('reports'),
          support: text('support'),
          ai_monthly_tokens: limit('ai_monthly_tokens'),
        } as PlanFeatures,
        is_active: form.get('is_active') === 'on',
        is_public: form.get('is_public') === 'on',
      };
      return plan ? updateSubscriptionPlan(plan.uuid, body) : createSubscriptionPlan(body);
    },
    onSuccess: async () => {
      toast.success('Saved');
      await qc.invalidateQueries({ queryKey: ['subscription'] });
      onClose();
    },
    onError: (e) => toast.error(errorText(e)),
  });
  const f = plan?.feature_config ?? {};
  const number = (name: string, label: string, value: number | string | null | undefined, placeholder?: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type="number" min={0} step={name === 'price' ? '0.01' : 1} defaultValue={value ?? ''} placeholder={placeholder} />
    </div>
  );
  const choice = (name: string, label: string, value: string, options: string[]) => (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <select id={name} name={name} defaultValue={value} className={select}>{options.map((o) => <option key={o}>{o}</option>)}</select>
    </div>
  );

  return (
    <Modal open onClose={onClose} size="lg" title={plan ? `Edit ${plan.name}` : 'New plan'} description="Limits and modules also change for businesses that have the plan. Their price does not.">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(new FormData(e.currentTarget)); }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" required defaultValue={plan?.name} />
          </div>
          {number('price', 'Price (LKR)', plan?.price, 'By agreement')}
          {choice('billing_cycle', 'Paid', plan?.billing_cycle ?? 'monthly', ['monthly', 'yearly', 'custom'])}
          {choice('plan_type', 'Type', plan?.plan_type ?? 'paid', ['paid', 'enterprise', 'trial', 'free'])}
          {number('max_users', 'Users', plan?.max_users, 'No limit')}
          {number('max_branches', 'Branches', plan?.max_branches, 'No limit')}
          {choice('modules', 'Modules', f.modules ?? 'all', ['core', 'all'])}
          {choice('reports', 'Reports', f.reports ?? 'advanced', ['basic', 'advanced', 'dedicated'])}
          {number('ai_monthly_tokens', 'AI tokens a month', f.ai_monthly_tokens, 'No limit')}
          {choice('support', 'Support', f.support ?? 'standard', ['standard', 'priority', 'dedicated'])}
          {number('trial_days', 'Trial days', plan?.trial_days ?? 0)}
          {number('grace_period_days', 'Days of grace after the end', plan?.grace_period_days ?? 7)}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="description">Description</Label>
          <textarea id="description" name="description" rows={2} defaultValue={plan?.description ?? ''} className="w-full rounded-md border border-input bg-background p-3 text-sm" />
        </div>
        <div className="flex gap-6 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="is_active" defaultChecked={plan?.is_active ?? true} /> Active</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="is_public" defaultChecked={plan?.is_public ?? true} /> Offered to businesses</label>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  );
}

export function PlansTab() {
  const qc = useQueryClient();
  const plans = useSubscriptionPlans();
  const [form, setForm] = useState<{ plan: SubscriptionPlan | null } | null>(null);
  const [deleting, setDeleting] = useState<SubscriptionPlan | null>(null);
  const remove = useMutation({
    mutationFn: (uuid: string) => deleteSubscriptionPlan(uuid),
    onSuccess: async () => {
      setDeleting(null);
      await qc.invalidateQueries({ queryKey: ['subscription'] });
    },
    onError: (e) => { setDeleting(null); toast.error(errorText(e)); },
  });
  const sorted = [...(plans.data || [])].sort(
    (a, b) => Number(b.is_public) - Number(a.is_public) || a.billing_cycle.localeCompare(b.billing_cycle) || Number(a.price ?? Infinity) - Number(b.price ?? Infinity),
  );

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><Button onClick={() => setForm({ plan: null })}>New plan</Button></div>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
        {sorted.map((p) => (
          <li key={p.uuid} className="flex flex-wrap items-center justify-between gap-4 p-4 text-sm">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-medium">
                {p.name}, {p.billing_cycle}: {p.price == null ? 'by agreement' : formatMoney(p.price, 'LKR')}
                {(!p.is_active || !p.is_public) && <span className="ml-2 font-normal text-muted-foreground">{p.is_active ? 'not offered' : 'inactive'}</span>}
              </p>
              <p className="text-muted-foreground">{planFeatures(p).join(' · ')}</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setForm({ plan: p })}>Edit</Button>
              <Button size="sm" variant="ghost" onClick={() => setDeleting(p)}>Delete</Button>
            </div>
          </li>
        ))}
      </ul>
      {form && <PlanForm plan={form.plan} onClose={() => setForm(null)} />}
      <ConfirmActionModal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => { if (deleting) remove.mutate(deleting.uuid); }}
        pending={remove.isPending}
        title={`Delete ${deleting?.name ?? ''}?`}
        description="Only a plan that no business has can be deleted."
        confirmLabel="Delete"
      />
    </div>
  );
}
