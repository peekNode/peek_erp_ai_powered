'use client';

import { useState } from 'react';
import { FileText, Loader2, Printer, Search, ShoppingCart } from 'lucide-react';
import { toast } from 'sonner';
import { Pagination } from '@/components/ui/Pagination';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { getQuotation, useCancelQuotation, useQuotations } from '@/hooks/useQuotations';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { usePrintContext } from '@/hooks/usePrintContext';
import { printQuotation } from '@/utils/printDocument';
import { cn } from '@/utils/cn';
import type { Quotation } from '@/types/quotation.types';

const PAGE_SIZE = 20;
const money = (n: number) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2 });

function stateOf(q: Quotation) {
  if (q.status === 'converted') return { label: 'Sold', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' };
  if (q.status === 'cancelled') return { label: 'Cancelled', cls: 'bg-muted text-muted-foreground' };
  return q.valid_until < new Intl.DateTimeFormat('en-CA').format(new Date())
    ? { label: 'Expired', cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' }
    : { label: 'Open', cls: 'bg-blue-500/10 text-blue-700 dark:text-blue-400' };
}

export function QuotationsTab({ onMakeBill }: { onMakeBill: (q: Quotation) => void }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [toCancel, setToCancel] = useState<Quotation | null>(null);
  const { ctx } = usePrintContext();
  const cancel = useCancelQuotation();
  const { data, isLoading, isError } = useQuotations({
    page,
    limit: PAGE_SIZE,
    search: useDebouncedValue(search.trim()) || undefined,
  });

  /** The list has no items; load them for printing or for the bill. */
  async function withItems(q: Quotation, then: (full: Quotation) => void) {
    setBusy(q.uuid);
    try {
      then(await getQuotation(q.uuid));
    } catch {
      toast.error('The quotation could not be loaded');
    } finally {
      setBusy(null);
    }
  }

  const button =
    'inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold hover:bg-muted disabled:opacity-50';

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          aria-label="Search quotations"
          className="h-10 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          placeholder="Search by quotation number or customer"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
        />
      </div>

      {isLoading ? (
        <Loader2 className="mx-auto my-16 h-6 w-6 animate-spin text-muted-foreground" />
      ) : isError ? (
        <p className="py-16 text-center text-sm text-destructive">The quotations could not be loaded.</p>
      ) : !data?.quotations.length ? (
        <div className="rounded-2xl border-2 border-dashed border-border/60 py-16 text-center text-sm text-muted-foreground">
          <FileText className="mx-auto mb-3 h-10 w-10 opacity-30" />
          {search ? 'No quotation found.' : 'No quotations yet. Add items in Billing and choose Quotation.'}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Quotation</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Valid until</th>
                  <th className="px-4 py-3 text-right font-semibold">Total</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {data.quotations.map((q) => {
                  const state = stateOf(q);
                  return (
                    <tr key={q.uuid}>
                      <td className="px-4 py-3">
                        <span className="font-semibold">{q.quotation_no}</span>
                        <span className="block text-xs text-muted-foreground">{new Date(q.createdAt).toLocaleDateString()}</span>
                      </td>
                      <td className="px-4 py-3">{q.customer?.name ?? q.customer_name ?? '–'}</td>
                      <td className="px-4 py-3">{new Date(`${q.valid_until}T00:00:00`).toLocaleDateString()}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{money(q.total_amount)}</td>
                      <td className="px-4 py-3">
                        <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', state.cls)}>{state.label}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          <button className={button} disabled={busy === q.uuid} onClick={() => withItems(q, (full) => printQuotation(full, ctx))}>
                            <Printer className="h-3.5 w-3.5" /> Print
                          </button>
                          {q.status === 'open' && (
                            <>
                              <button className={button} disabled={busy === q.uuid} onClick={() => withItems(q, onMakeBill)}>
                                <ShoppingCart className="h-3.5 w-3.5" /> Make bill
                              </button>
                              <button className={cn(button, 'text-muted-foreground')} onClick={() => setToCancel(q)}>Cancel</button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={page} limit={PAGE_SIZE} total={data.meta.total} onPage={setPage} />
        </div>
      )}

      <ConfirmActionModal
        open={!!toCancel}
        onClose={() => setToCancel(null)}
        onConfirm={async () => {
          await cancel.mutateAsync(toCancel!.uuid).catch(() => null);
          setToCancel(null);
        }}
        pending={cancel.isPending}
        title={`Cancel ${toCancel?.quotation_no ?? 'the quotation'}?`}
        description="It can still be printed, but no bill can be made from it."
        confirmLabel="Cancel quotation"
        cancelLabel="Keep"
      />
    </div>
  );
}
