'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Banknote, Building2, Check, Loader2, Printer, X } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useFinanceBanks } from '@/hooks/usePurchases';
import { usePaymentPreview, useRecordInstallmentPayment } from '@/hooks/useInstallments';
import { usePrintContext } from '@/hooks/usePrintContext';
import { printInstallmentReceipt } from '@/utils/printDocument';
import type { InstallmentContract } from '@/types/installment.types';

const money = (n: number) =>
  Number(n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const WHEN = { arrears: 'Arrears', this_month: 'This month', later: 'Coming month' } as const;

/** Receive any amount: the server divides it, arrears first, and the preview shows how. */
export function PaymentModal({ contract, onClose }: { contract: InstallmentContract; onClose: () => void }) {
  const due = contract.due!;
  const next = contract.payments?.find((p) => p.left)?.left ?? 0;
  const [amount, setAmount] = useState(String(due.due_now || next));
  const [method, setMethod] = useState<'cash' | 'bank'>('cash');
  const [bankUuid, setBankUuid] = useState('');
  const { data: banks = [] } = useFinanceBanks();
  const { ctx } = usePrintContext();
  const record = useRecordInstallmentPayment();

  const value = Math.round(Number(amount) * 100) / 100 || 0;
  const asked = useDebouncedValue(value);
  const preview = usePaymentPreview(contract.uuid, asked);
  const settled = asked === value && !preview.isFetching;
  const problem =
    value > due.total_left
      ? `The customer owes only ${money(due.total_left)} in total.`
      : preview.isError && settled
        ? 'This amount cannot be calculated.'
        : '';
  const ready = value > 0 && settled && !problem && Boolean(preview.data);

  async function save(andPrint: boolean) {
    if (method === 'bank' && !bankUuid) {
      toast.error('Choose the bank account');
      return;
    }
    const result = await record
      .mutateAsync({
        contractUuid: contract.uuid,
        payload: { payment_method: method, paid_amount: value, ...(method === 'bank' && { bank_uuid: bankUuid }) },
      })
      .catch(() => null); // the hook shows the message
    if (!result) return;
    if (andPrint) printInstallmentReceipt(contract, result.receipt, ctx);
    onClose();
  }

  const quick = [
    due.arrears_count > 0 && { label: 'Arrears', value: due.arrears + due.interest + due.tax },
    due.this_month > 0 && { label: due.arrears_count ? 'Arrears and this month' : 'This month', value: due.due_now },
    !due.due_now && next > 0 && { label: 'Next instalment', value: next },
    { label: 'Everything', value: due.total_left },
  ].filter((q): q is { label: string; value: number } => Boolean(q));

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="pay-title" className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-border bg-background">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h3 id="pay-title" className="font-bold">Receive payment</h3>
            <p className="text-xs text-muted-foreground">{contract.contract_code} · {contract.customer?.name ?? 'Walk-in'}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
        </div>

        <div className="space-y-4 p-5">
          <div>
            <label htmlFor="pay-amount" className="mb-1 block text-xs font-semibold text-muted-foreground">Amount the customer pays</label>
            <input
              id="pay-amount" type="number" inputMode="decimal" min="0.01" step="0.01" max={due.total_left} autoFocus
              value={amount} onChange={(e) => setAmount(e.target.value)}
              className="h-12 w-full rounded-xl border border-border bg-background px-3 text-xl font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {quick.map((q) => (
                <button
                  key={q.label} type="button" onClick={() => setAmount(q.value.toFixed(2))}
                  className={cn('rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums', Math.abs(q.value - value) < 0.005 ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted')}
                >
                  {q.label} {money(q.value)}
                </button>
              ))}
            </div>
            {problem && <p role="alert" className="mt-2 text-sm text-destructive">{problem}</p>}
          </div>

          {preview.data && value > 0 && !problem && (
            <div className={cn('rounded-xl border border-border transition-opacity', !settled && 'opacity-50')} aria-live="polite">
              <p className="border-b border-border px-3 py-2 text-xs font-semibold text-muted-foreground">How it is used</p>
              <ul className="divide-y divide-border/60">
                {preview.data.lines.map((l) => (
                  <li key={l.uuid} className="flex justify-between gap-3 px-3 py-2 text-sm">
                    <span>
                      Instalment {l.number} <span className="text-xs text-muted-foreground">· {WHEN[l.when]}</span>
                      {(l.interest > 0 || l.tax > 0) && (
                        <span className="block text-xs text-muted-foreground">of it arrears interest {money(l.interest)}, special tax {money(l.tax)}</span>
                      )}
                      {l.still_open > 0 && (
                        <span className={cn('block text-xs', l.when === 'later' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400')}>
                          {l.when === 'later' ? 'reduced to' : 'still open'} {money(l.still_open)}
                        </span>
                      )}
                    </span>
                    <span className="font-semibold tabular-nums">{money(l.principal + l.interest + l.tax)}</span>
                  </li>
                ))}
              </ul>
              <p className="flex justify-between border-t border-border px-3 py-2 text-sm">
                <span className="text-muted-foreground">Still to pay after this</span>
                <span className="font-semibold tabular-nums">{money(preview.data.balance_after)}</span>
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            {(['cash', 'bank'] as const).map((m) => (
              <button
                key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)}
                className={cn('flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-semibold', method === m ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground')}
              >
                {m === 'cash' ? <Banknote className="h-4 w-4" /> : <Building2 className="h-4 w-4" />}
                {m === 'cash' ? 'Cash' : 'Bank'}
              </button>
            ))}
          </div>
          {method === 'bank' && (
            <select
              aria-label="Bank account" value={bankUuid} onChange={(e) => setBankUuid(e.target.value)}
              className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="">Choose the bank account</option>
              {banks.map((b) => <option key={b.uuid} value={b.uuid}>{b.bank_name} · {b.account_number}</option>)}
            </select>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => save(false)} disabled={!ready || record.isPending} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-border text-sm font-bold hover:bg-muted disabled:opacity-50">
              <Check className="h-4 w-4" /> Save
            </button>
            <button onClick={() => save(true)} disabled={!ready || record.isPending} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {record.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />} Save and print
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
