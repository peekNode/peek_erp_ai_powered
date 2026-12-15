'use client';

import { useState } from 'react';
import { Check, ChevronRight, Loader2, X } from 'lucide-react';
import { useActionDecision, useAiActions } from '@/hooks/useAi';
import { useCurrencySymbol } from '@/hooks/useCurrencySymbol';
import { cn } from '@/utils/cn';
import type { AiAction } from '@/types/ai.types';
import { formatValue } from './format';

const STATUS: Record<AiAction['status'], string> = {
  pending: 'Waiting for approval',
  running: 'Being carried out',
  done: 'Done',
  failed: 'Failed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  replaced: 'Replaced by a newer draft',
  expired: 'Expired, prepare it again',
  unclear: 'Interrupted: check the records before repeating it',
};

/** Drafts shown inside an answer. Loaded by id, so an old conversation shows the present state. */
export function ActionList({ ids }: { ids: string[] }) {
  const { data, isLoading, isError } = useAiActions({ ids });
  if (isLoading) return <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Loading drafts" />;
  if (isError || !data) return <p className="text-sm text-destructive">The drafts could not be loaded.</p>;
  return <div className="space-y-3">{data.map((a) => <ActionCard key={a.id} action={a} startOpen={data.length <= 3} />)}</div>;
}

/** Everything waiting for the user or prepared by them, and what was decided before. */
export function Approvals() {
  const [showHandled, setShowHandled] = useState(false);
  const open = useAiActions({ open: true });
  const handled = useAiActions({ open: false }, showHandled);
  if (open.isLoading) return <div className="flex justify-center p-12"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  if (open.isError || !open.data) return <p className="p-6 text-sm text-destructive">The drafts could not be loaded.</p>;
  return (
    <div className="max-w-4xl space-y-4">
      {open.data.length ? (
        open.data.map((a) => <ActionCard key={a.id} action={a} startOpen={open.data.length <= 3} />)
      ) : (
        <p className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Nothing is waiting. Ask the assistant to prepare purchase orders, stock transfers or write-offs of expired stock.
        </p>
      )}
      <button type="button" aria-expanded={showHandled} onClick={() => setShowHandled(!showHandled)} className="text-sm text-muted-foreground hover:text-foreground">
        {showHandled ? 'Hide' : 'Show'} earlier decisions
      </button>
      {showHandled && (handled.isLoading ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : handled.data?.length ? (
        handled.data.map((a) => <ActionCard key={a.id} action={a} startOpen={false} />)
      ) : <p className="text-sm text-muted-foreground">No decisions yet.</p>)}
    </div>
  );
}

function ActionCard({ action: a, startOpen }: { action: AiAction; startOpen: boolean }) {
  const currency = useCurrencySymbol();
  const decide = useActionDecision();
  const [changed, setChanged] = useState<Record<number, string>>({});
  const [open, setOpen] = useState(startOpen);
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const quantity = (line: AiAction['lines'][number]) => {
    const text = changed[line.index];
    return text === undefined ? line.quantity : Number(text);
  };
  const quantities = a.lines.map(quantity);
  const valid = quantities.every((n) => Number.isFinite(n) && n >= 0) && quantities.some((n) => n > 0) && !Object.values(changed).some((v) => v.trim() === '');
  const total = a.lines.reduce((sum, line, i) => sum + (quantities[i] || 0) * line.unit_cost, 0);
  const shown = expanded ? a.lines : a.lines.slice(0, 8);
  const busy = decide.isPending;

  const approve = () => {
    setConfirming(false);
    decide.mutate({
      id: a.id,
      decision: 'approve',
      lines: a.lines.filter((line) => quantity(line) !== line.quantity).map((line) => ({ index: line.index, quantity: quantity(line) })),
    });
  };
  const date = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <section aria-label={a.title} className="rounded-xl border border-border bg-card p-4 text-card-foreground">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full flex-wrap items-start justify-between gap-2 text-left">
        <div>
          <h4 className="flex items-center gap-1 text-sm font-semibold">
            <ChevronRight className={cn('h-4 w-4 shrink-0 transition-transform', open && 'rotate-90')} aria-hidden /> {a.title}
          </h4>
          <p className="pl-5 text-xs text-muted-foreground">
            {formatValue(total, 'money', currency)} · {a.lines.length} {a.lines.length === 1 ? 'product' : 'products'} · {a.requested_by}, {date(a.created_at)}
            {a.status === 'pending' && ` · valid until ${date(a.expires_at)}`}
          </p>
        </div>
        <span className={cn('rounded-full px-2.5 py-1 text-xs', a.status === 'done' ? 'bg-primary/10 text-primary' : ['failed', 'unclear'].includes(a.status) ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground')}>
          {STATUS[a.status]}{a.reference && `: ${a.reference}`}
        </span>
      </button>

      {open && <>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              {/* Quantity comes second, so it is visible on a phone without scrolling */}
              <th className="py-1.5 pr-2 text-left font-medium">{a.columns[0].label}</th>
              <th className="px-2 py-1.5 text-right font-medium">{a.quantity_label}</th>
              {a.columns.slice(1).map((c) => <th key={c.key} className="px-2 py-1.5 text-right font-medium">{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {shown.map((line) => (
              <tr key={line.index} className={cn('border-b border-border/50 last:border-0', quantity(line) === 0 && 'opacity-50')}>
                <td className="min-w-24 py-1.5 pr-2 font-medium">{line.product}</td>
                <td className="px-2 py-1 text-right tabular-nums">
                  {a.can_approve ? (
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={changed[line.index] ?? line.quantity}
                      disabled={busy}
                      onChange={(e) => setChanged({ ...changed, [line.index]: e.target.value })}
                      aria-label={`${a.quantity_label}: ${line.product}`}
                      className="h-7 w-20 rounded-md border border-input bg-background px-2 text-right outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  ) : formatValue(line.quantity, 'num', currency)}
                </td>
                {a.columns.slice(1).map((c) => (
                  <td key={c.key} className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{formatValue(line[c.key], c.format, currency)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {a.lines.length > 8 && (
        <button type="button" onClick={() => setExpanded(!expanded)} className="mt-2 text-xs text-primary hover:underline">
          {expanded ? 'Show fewer' : `Show all ${a.lines.length} lines`}
        </button>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-muted-foreground">
          <p className="text-sm font-semibold text-foreground">{formatValue(total, 'money', currency)}</p>
          {a.status === 'pending' && <p>{a.effect}</p>}
          {a.decided_by && a.decided_at && <p>{a.decided_by}, {date(a.decided_at)}{a.note && `: ${a.note}`}</p>}
          {a.error && <p className="text-destructive">{a.error}</p>}
          {a.status === 'pending' && !a.can_approve && <p>An owner or manager with approval rights must approve this.</p>}
        </div>
        <div className="flex gap-2">
          {(a.can_cancel || a.can_approve) && !confirming && (
            <button type="button" disabled={busy} onClick={() => decide.mutate({ id: a.id, decision: 'reject' })} className="flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm hover:bg-muted disabled:opacity-50">
              <X className="h-4 w-4" /> {a.can_cancel ? 'Cancel draft' : 'Reject'}
            </button>
          )}
          {a.can_approve && (confirming ? (
            <>
              <button type="button" onClick={() => setConfirming(false)} className="h-9 rounded-lg border border-border px-3 text-sm hover:bg-muted">Go back</button>
              <button type="button" autoFocus onClick={approve} className="flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm text-primary-foreground hover:opacity-90">
                <Check className="h-4 w-4" /> Yes, approve {formatValue(total, 'money', currency)}
              </button>
            </>
          ) : (
            <button type="button" disabled={busy || !valid} onClick={() => setConfirming(true)} className="flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm text-primary-foreground hover:opacity-90 disabled:opacity-50">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Approve
            </button>
          ))}
        </div>
      </div>
      </>}
    </section>
  );
}
