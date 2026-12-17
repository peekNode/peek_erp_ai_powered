'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import {
  adminApproveBankTransfer, adminListBankTransfers, adminOpenBankTransferReceipt, adminRejectBankTransfer, type Payment,
} from '@/services/subscription.service';
import { errorText, formatMoney } from './subscription.utils';

export function BankTransfersTab() {
  const qc = useQueryClient();
  const transfers = useQuery({ queryKey: ['bank_transfers', 'pending_review'], queryFn: () => adminListBankTransfers('pending_review') });
  const [rejecting, setRejecting] = useState<Payment | null>(null);
  const [note, setNote] = useState('');

  const decide = useMutation({
    mutationFn: async ({ uuid, approve }: { uuid: string; approve: boolean }) => {
      if (approve) await adminApproveBankTransfer(uuid);
      else await adminRejectBankTransfer(uuid, note || undefined);
    },
    onSuccess: async (_, { approve }) => {
      toast.success(approve ? 'Approved. The subscription is active.' : 'Rejected. The owner gets a message.');
      setRejecting(null);
      setNote('');
      await Promise.all([qc.invalidateQueries({ queryKey: ['bank_transfers'] }), qc.invalidateQueries({ queryKey: ['subscription'] })]);
    },
    onError: (e) => toast.error(errorText(e)),
  });

  if (!transfers.data?.length) {
    return (
      <p className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
        {transfers.isLoading ? 'Loading…' : transfers.isError ? 'The transfers could not be loaded.' : 'No transfers to check.'}
      </p>
    );
  }
  return (
    <>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
        {transfers.data.map((p) => {
          const sub = p.subscription;
          const currency = sub?.currency_code || 'LKR';
          return (
            <li key={p.uuid} className="flex flex-wrap items-center justify-between gap-4 p-4 text-sm">
              <div className="space-y-1">
                <p className="font-medium">{sub?.business?.name ?? 'Business'}: {sub?.plan?.name}, {sub?.plan?.billing_cycle}</p>
                <p>{formatMoney(p.amount, currency)} transferred, price {formatMoney(sub?.price_at_subscription ?? 0, currency)}</p>
                <p className="text-muted-foreground">{new Date(p.payment_date).toLocaleString('en-GB')}, {p.payer_name || 'no name'}, reference {p.bank_reference || 'none'}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {p.receipt_url && (
                  <Button size="sm" variant="ghost" onClick={() => adminOpenBankTransferReceipt(p.uuid).catch(() => toast.error('Could not open the receipt'))}>Receipt</Button>
                )}
                <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => setRejecting(p)}>Reject</Button>
                <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ uuid: p.uuid, approve: true })}>Approve</Button>
              </div>
            </li>
          );
        })}
      </ul>
      <Modal open={Boolean(rejecting)} onClose={() => setRejecting(null)} title="Reject the transfer?" description="The owner is told and can send it again.">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (rejecting) decide.mutate({ uuid: rejecting.uuid, approve: false }); }}>
          <div className="space-y-1.5">
            <Label htmlFor="note">Reason</Label>
            <Input id="note" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRejecting(null)}>Back</Button>
            <Button type="submit" variant="destructive" disabled={decide.isPending}>Reject</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
