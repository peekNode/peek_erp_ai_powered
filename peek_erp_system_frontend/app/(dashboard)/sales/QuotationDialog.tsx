'use client';

import { useState } from 'react';
import { FileText, Loader2, Printer, Save, X } from 'lucide-react';
import { useCreateQuotation } from '@/hooks/useQuotations';
import { usePrintContext } from '@/hooks/usePrintContext';
import { printQuotation } from '@/utils/printDocument';
import type { AnyCartItem, CartItem, NonStockCartItem } from '@/types/sales.types';

const inputCls =
  'w-full rounded-xl border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30';
const labelCls = 'block text-xs font-semibold text-muted-foreground mb-1';

/** Day in the local time zone, `days` from now. */
function dayFromNow(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return new Intl.DateTimeFormat('en-CA').format(d);
}

/** Saves what is on the bill as a quotation. Stock and money are not touched. */
export function QuotationDialog({
  cart,
  customer,
  total,
  onClose,
  onSaved,
}: {
  cart: AnyCartItem[];
  customer: { uuid: string; name: string } | null;
  total: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { ctx, quotationValidDays, quotationTerms } = usePrintContext();
  const create = useCreateQuotation();
  const [name, setName] = useState('');
  // Until somebody changes them, these follow the settings
  const [validUntil, setValidUntil] = useState<string | null>(null);
  const [notes, setNotes] = useState<string | null>(null);
  const [sign, setSign] = useState<boolean | null>(null);
  const withSignature = sign ?? ctx.signature!.enabled;

  async function save(andPrint: boolean) {
    const quotation = await create
      .mutateAsync({
        customer_uuid: customer?.uuid ?? null,
        customer_name: customer ? null : name.trim() || null,
        valid_until: validUntil ?? dayFromNow(quotationValidDays),
        notes: (notes ?? quotationTerms).trim() || null,
        with_signature: withSignature,
        items: cart
          .filter((c): c is CartItem => 'stock_uuid' in c)
          .map((c) => ({
            stock_uuid: c.stock_uuid,
            quantity: c.quantity,
            selling_price: c.selling_price,
            discount_per_unit: c.discount_per_unit,
          })),
        non_stock_items: cart
          .filter((c): c is NonStockCartItem => c.kind === 'non_stock')
          .map((c) => ({
            name: c.name,
            unit: c.unit,
            quantity: c.quantity,
            cost_per_unit: c.cost_per_unit,
            selling_price: c.selling_price,
            discount_per_unit: c.discount_per_unit,
          })),
      })
      .catch(() => null); // the hook shows the message
    if (!quotation) return;
    onSaved();
    if (andPrint) printQuotation(quotation, ctx);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="quotation-title" className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-background shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 id="quotation-title" className="flex items-center gap-2 font-bold">
              <FileText className="h-4 w-4 text-primary" /> New quotation
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {cart.length} item{cart.length === 1 ? '' : 's'}, total {total}. Nothing is taken from the stock.
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {customer ? (
            <p className="text-sm">
              For <b>{customer.name}</b>
            </p>
          ) : (
            <div>
              <label htmlFor="q-name" className={labelCls}>Customer name</label>
              <input id="q-name" className={inputCls} maxLength={150} value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" />
            </div>
          )}
          <div>
            <label htmlFor="q-valid" className={labelCls}>Valid until</label>
            <input
              id="q-valid"
              type="date"
              className={inputCls}
              min={dayFromNow(0)}
              value={validUntil ?? dayFromNow(quotationValidDays)}
              onChange={(e) => setValidUntil(e.target.value || null)}
            />
          </div>
          <div>
            <label htmlFor="q-notes" className={labelCls}>Terms</label>
            <textarea id="q-notes" rows={3} maxLength={500} className={inputCls} value={notes ?? quotationTerms} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={withSignature} onChange={(e) => setSign(e.target.checked)} />
            <span className="text-sm">
              <span className="font-semibold">Authorised signature</span>
              <span className="block text-xs text-muted-foreground">
                {ctx.signature?.name
                  ? `${ctx.signature.name}${ctx.signature.title ? `, ${ctx.signature.title}` : ''}${ctx.signature.image ? '' : ' (line to sign by hand)'}`
                  : 'Prints a line to sign by hand. Add the name and signature in Settings, Printing.'}
              </span>
            </span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => save(false)}
              disabled={create.isPending}
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-border text-sm font-bold hover:bg-muted disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> Save
            </button>
            <button
              onClick={() => save(true)}
              disabled={create.isPending}
              className="flex h-11 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
              Save and print {ctx.quotationPaper}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
