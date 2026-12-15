'use client';

import { useState } from 'react';
import { ArrowLeftRight, CalendarX, ChevronDown, ClipboardCheck, Hourglass, Loader2, PackageX, ShoppingCart } from 'lucide-react';
import { useCurrencySymbol } from '@/hooks/useCurrencySymbol';
import { usePermission } from '@/hooks/usePermission';
import { useAiStatus, usePrepareAction, useStockPlan } from '@/hooks/useAi';
import type { ActionType, StockPlanItem } from '@/types/ai.types';
import { cn } from '@/utils/cn';
import { ActionList } from './Actions';
import { ExplainProvider, ExplainScreen } from './Explain';
import { formatDay, formatValue } from './format';

const ICON: Record<StockPlanItem['kind'], React.ElementType> = {
  order: ShoppingCart, transfer: ArrowLeftRight, expired: CalendarX, expiring: Hourglass, not_selling: PackageX,
};
const PREPARE: Record<ActionType, string> = {
  purchase_order: 'Prepare the orders', stock_transfer: 'Prepare the transfers', expired_write_off: 'Prepare the write-off',
};

/** What to do with the stock today. Worked out with fixed rules; the AI only explains it on request. */
export function StockPlan({ branchId }: { branchId: string | null }) {
  const { hasPermission } = usePermission();
  const { data: status } = useAiStatus(hasPermission('BACKEND:AI:ASSISTANT:CREATE'));
  const { data, isLoading, isError } = useStockPlan(branchId, !!status?.enabled);
  if (!status?.enabled || isError) return null;
  const today = data?.as_of ?? '';
  return (
    <section className="mb-6 space-y-4 rounded-2xl border border-border/40 bg-card p-5">
      <h2 className="flex items-center gap-2 text-base font-bold"><ClipboardCheck className="h-5 w-5 text-primary" aria-hidden /> What to do today</h2>
      {isLoading && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" />}
      {data && !data.items.length && <p className="text-sm text-muted-foreground">Nothing needs your attention. Your stock is in good order.</p>}
      {data && data.items.length > 0 && (
        <>
          <ul className="divide-y divide-border/40">
            {data.items.map((item) => <Item key={`${branchId}-${item.kind}`} item={item} branchId={branchId} />)}
          </ul>
          <ExplainProvider view={{ screen: 'stock', from: today, to: today, group_by: 'day', branch_id: branchId }}>
            <ExplainScreen title="Where should I start?" />
          </ExplainProvider>
        </>
      )}
    </section>
  );
}

function Item({ item, branchId }: { item: StockPlanItem; branchId: string | null }) {
  const currency = useCurrencySymbol();
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState<string[]>([]);
  const prepare = usePrepareAction(setDrafts);
  const Icon = ICON[item.kind];
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start gap-3">
        <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', item.kind === 'expired' ? 'text-destructive' : 'text-muted-foreground')} aria-hidden />
        <div className="min-w-0 flex-1 basis-64">
          <p className="text-sm font-semibold">{item.title}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{item.text}</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted/50 hover:text-foreground">
            Show products <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} aria-hidden />
          </button>
          {item.action && !drafts.length && (
            <button
              type="button"
              disabled={prepare.isPending}
              onClick={() => prepare.mutate({ type: item.action!, branchId })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {prepare.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
              {PREPARE[item.action]}
            </button>
          )}
        </div>
      </div>
      {open && (
        <ul className="mt-2 space-y-1 pl-8 text-sm">
          {item.lines.map((l, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-x-4 rounded-lg px-2 py-1 odd:bg-muted/30">
              <span className="min-w-0">
                <span className="font-medium">{l.product}</span>
                <span className="text-muted-foreground">
                  {l.from ? ` · ${l.from} → ${l.branch}` : l.branch ? ` · ${l.branch}` : ''}
                  {l.expiry_date ? ` · expires ${formatDay(l.expiry_date, false)}` : ''}
                  {l.on_hand !== undefined ? ` · ${formatValue(l.on_hand, 'num', currency)} left` : ''}
                </span>
              </span>
              <span className="tabular-nums">{formatValue(l.quantity, 'num', currency)} units · {formatValue(l.value, 'money', currency)}</span>
            </li>
          ))}
          {item.count > item.lines.length && <li className="px-2 text-xs text-muted-foreground">and {item.count - item.lines.length} more</li>}
        </ul>
      )}
      {drafts.length > 0 && <div className="mt-3 pl-8"><ActionList ids={drafts} /></div>}
    </li>
  );
}
