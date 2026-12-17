'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/utils/cn';
import { createStripeCheckoutSession, submitBankTransfer, type SubscriptionPlan } from '@/services/subscription.service';
import { CYCLE_LABEL, errorText, formatMoney } from './subscription.utils';

interface Props {
  plan: SubscriptionPlan;
  /** What the business pays; can differ from the list price */
  price: number;
  currency: string;
  businessId: string;
  onClose: () => void;
}

export function PaymentModal({ plan, price, currency, businessId, onClose }: Props) {
  const qc = useQueryClient();
  const [method, setMethod] = useState<'bank' | 'card'>('bank');

  const pay = useMutation({
    mutationFn: async (form: FormData) => {
      if (method === 'card') {
        const back = `${window.location.origin}/subscriptions`;
        const { url } = await createStripeCheckoutSession({
          business_id: businessId,
          subscription_plan_uuid: plan.uuid,
          success_url: `${back}?status=success`,
          cancel_url: `${back}?status=cancel`,
        });
        window.location.href = url;
        return;
      }
      form.set('business_id', businessId);
      form.set('subscription_plan_uuid', plan.uuid);
      await submitBankTransfer(form);
      toast.success('Sent. The plan starts as soon as the transfer has been checked.');
      await Promise.all([qc.invalidateQueries({ queryKey: ['subscription'] }), qc.invalidateQueries({ queryKey: ['payments'] })]);
      onClose();
    },
    onError: (e) => toast.error(errorText(e)),
  });

  return (
    <Modal open onClose={onClose} title={`${plan.name}, ${formatMoney(price, currency)} per ${CYCLE_LABEL[plan.billing_cycle]}`} description="Days that are already paid are not lost.">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          pay.mutate(new FormData(e.currentTarget));
        }}
      >
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Pay with">
          {([['bank', 'Bank transfer'], ['card', 'Card']] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={method === id}
              onClick={() => setMethod(id)}
              className={cn('rounded-lg border px-4 py-2.5 text-sm font-medium', method === id ? 'border-primary bg-primary/5 text-primary' : 'border-border')}
            >
              {label}
            </button>
          ))}
        </div>

        {method === 'bank' ? (
          <>
            <p className="text-sm text-muted-foreground">Transfer the amount, then send us the receipt. We check it and start the plan.</p>
            <div className="space-y-1.5">
              <Label htmlFor="payer_name">Name of the payer</Label>
              <Input id="payer_name" name="payer_name" required maxLength={120} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bank_reference">Reference of the transfer</Label>
              <Input id="bank_reference" name="bank_reference" maxLength={120} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="receipt">Receipt (picture or PDF)</Label>
              <Input id="receipt" name="receipt" type="file" accept="image/*,application/pdf" required />
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">You pay on the page of Stripe. The plan starts by itself after the payment.</p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={pay.isPending}>
            {pay.isPending ? 'Please wait…' : method === 'bank' ? 'Send receipt' : 'Pay by card'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
