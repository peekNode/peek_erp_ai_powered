'use client';

import { Lightbulb, Plus, X } from 'lucide-react';
import { useCurrencySymbol } from '@/hooks/useCurrencySymbol';
import type { AnyCartItem, SaleSuggestion } from '@/types/sales.types';

/** Goes well with the products on the bill. Add puts one on the bill, the cross removes it for this bill. */
export function SuggestionBox({ items, cart, onAdd, onRemove }: {
  items: SaleSuggestion[];
  cart: AnyCartItem[];
  onAdd: (item: SaleSuggestion) => void;
  onRemove: (item: SaleSuggestion) => void;
}) {
  const currency = useCurrencySymbol();
  if (!items.length) return null;
  const nameOf = (id: string) => {
    const item = cart.find((c) => 'product_uuid' in c && c.product_uuid === id);
    return item && 'product_name' in item ? item.product_name : null;
  };
  return (
    <section aria-label="Suggested products" className="mt-3 rounded-xl border border-border/60 bg-background/60 p-3">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
        <Lightbulb className="h-3.5 w-3.5 text-amber-500" aria-hidden /> Customers also buy
      </p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((s) => {
          const because = nameOf(s.because_product_uuid);
          return (
            <li key={s.product_uuid} className="flex items-center gap-2 rounded-lg border border-border/50 bg-card px-2.5 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold" title={s.product.name}>{s.product.name}</p>
                <p className="truncate text-xs text-muted-foreground" title={because ? `${s.share_pct} of 100 buyers of ${because} also buy this` : undefined}>
                  {currency}{s.selling_price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  {because && ` · with ${because}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onAdd(s)}
                aria-label={`Add ${s.product.name} to the bill`}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-bold text-primary-foreground hover:bg-primary/90"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden /> Add
              </button>
              <button
                type="button"
                onClick={() => onRemove(s)}
                aria-label={`Remove the suggestion ${s.product.name}`}
                title="Remove from suggestions"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
