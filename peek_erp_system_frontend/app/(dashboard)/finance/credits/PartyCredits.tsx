'use client';

import { Fragment, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, CheckCircle2, ChevronDown, ChevronRight, Phone, User, Truck, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';
import { useBanks, usePartyCredits, usePayParty } from '@/hooks/useFinance';
import { PartyCredit } from '@/types/finance.types';

const fmt = (n: number) =>
  new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0);

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

const cents = (v: number) => Math.round(v * 100) / 100;

const inputCls =
  'w-full bg-background border border-border/50 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition-all';

/** The order the server pays credits off in: earliest due date, then the oldest */
const payOrder = (a: PartyCredit, b: PartyCredit) =>
  String(a.due_date).localeCompare(String(b.due_date)) ||
  String(a.start_date).localeCompare(String(b.start_date)) ||
  String(a.created_at ?? a.createdAt ?? '').localeCompare(String(b.created_at ?? b.createdAt ?? ''));

type Kind = 'receivable' | 'payable';

export function PartyCredits({
  party,
  onClose,
}: {
  party: { type: string; uuid: string; name?: string | null };
  onClose: () => void;
}) {
  const { data, isLoading, isError, refetch } = usePartyCredits(party.type, party.uuid);
  const { data: bankData } = useBanks();
  const banks = (bankData?.banks ?? []).filter((b) => b.is_active);
  const pay = usePayParty(party.type, party.uuid);

  // money owed to the shop, or owed by the shop: a supplier can have both (e.g. a refund)
  const [kindChoice, setKindChoice] = useState<Kind | null>(null);
  const kind: Kind =
    kindChoice ??
    (data && data.receivable.count === 0 && data.payable.count > 0 ? 'payable' : 'receivable');
  const both = !!data && data.receivable.count > 0 && data.payable.count > 0;
  const totals = data ? data[kind] : null;

  const credits = useMemo(() => (data?.credits ?? []).filter((c) => c.credit_type === kind), [data, kind]);
  const open = useMemo(() => credits.filter((c) => c.remaining > 0).sort(payOrder), [credits]);

  const [showSettled, setShowSettled] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  // payment form
  const [amountText, setAmountText] = useState('');
  const [method, setMethod] = useState<'cash' | 'bank'>('cash');
  const [bankUuid, setBankUuid] = useState('');
  const [note, setNote] = useState('');
  const [manual, setManual] = useState(false);
  const [manualAmounts, setManualAmounts] = useState<Record<string, string>>({});

  const outstanding = totals?.outstanding ?? 0;
  const manualTotal = cents(open.reduce((s, c) => s + (Number(manualAmounts[c.uuid]) || 0), 0));
  const amount = manual ? manualTotal : cents(Number(amountText) || 0);

  // what this payment does to each open credit, as the server will do it
  const plan = useMemo(() => {
    const out: Record<string, number> = {};
    if (manual) {
      for (const c of open) out[c.uuid] = cents(Number(manualAmounts[c.uuid]) || 0);
      return out;
    }
    let left = amount;
    for (const c of open) {
      const take = cents(Math.max(0, Math.min(left, c.remaining)));
      out[c.uuid] = take;
      left = cents(left - take);
    }
    return out;
  }, [manual, manualAmounts, open, amount]);

  const tooMuchOn = manual ? open.find((c) => (plan[c.uuid] ?? 0) > c.remaining) : undefined;
  const error =
    amount <= 0
      ? ''
      : amount > outstanding
        ? `More than what is open (${fmt(outstanding)})`
        : tooMuchOn
          ? `${tooMuchOn.credit_code}: only ${fmt(tooMuchOn.remaining)} is left`
          : method === 'bank' && !bankUuid
            ? 'Choose the bank account'
            : '';
  const ready = amount > 0 && !error;

  const reset = () => {
    setAmountText('');
    setNote('');
    setManualAmounts({});
  };

  const submit = async () => {
    if (!ready) return;
    await pay.mutateAsync({
      amount,
      credit_type: kind,
      ledger_type: method,
      ...(method === 'bank' ? { bank_uuid: bankUuid } : {}),
      ...(note.trim() ? { remarks: note.trim() } : {}),
      ...(manual
        ? { allocations: open.filter((c) => (plan[c.uuid] ?? 0) > 0).map((c) => ({ credit_uuid: c.uuid, amount: plan[c.uuid] })) }
        : {}),
    });
    reset();
    refetch();
  };

  const shown = showSettled ? credits : credits.filter((c) => c.remaining > 0);
  const payments = (data?.payments ?? []).filter((p) => p.credit_type === kind);
  const name = data?.party.name || party.name || 'Unknown party';
  const PartyIcon = party.type === 'supplier' ? Truck : User;
  const receiving = kind === 'receivable';

  // Rendered on <body>: inside the page an animated container would keep it under the top bar
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-stretch justify-end">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-4xl bg-card border-l border-border/50 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-border/40">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <PartyIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-base truncate">{name}</h3>
              <p className="text-xs text-muted-foreground flex items-center gap-2">
                <span className="capitalize">{party.type}</span>
                {data?.party.phone && (
                  <span className="flex items-center gap-1"><Phone className="w-3 h-3" />{data.party.phone}</span>
                )}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-muted/40 flex items-center justify-center hover:bg-muted/70">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {isLoading ? (
            <div className="py-20 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          ) : isError || !data || !totals ? (
            <div className="py-20 text-center text-sm text-muted-foreground">
              Could not load this party. <button className="text-primary font-bold" onClick={() => refetch()}>Try again</button>
            </div>
          ) : (
            <>
              {both && (
                <div className="inline-flex rounded-xl border border-border/50 p-1">
                  {(['receivable', 'payable'] as Kind[]).map((k) => (
                    <button key={k} onClick={() => { setKindChoice(k); reset(); }}
                      className={cn('px-3 h-8 rounded-lg text-xs font-bold', kind === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
                      {k === 'receivable' ? 'They owe you' : 'You owe them'}
                    </button>
                  ))}
                </div>
              )}

              {/* Totals */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { label: receiving ? 'Total given on credit' : 'Total bought on credit', value: totals.total, sub: `${totals.count} credit${totals.count === 1 ? '' : 's'}` },
                  { label: 'Paid so far', value: totals.paid, cls: 'text-emerald-600' },
                  { label: receiving ? 'Still to collect' : 'Still to pay', value: totals.outstanding, cls: 'text-primary', sub: `${totals.open_count} open` },
                  { label: 'Overdue', value: totals.overdue, cls: totals.overdue > 0 ? 'text-rose-600' : '' },
                ].map((t) => (
                  <div key={t.label} className="rounded-2xl border border-border/40 bg-muted/10 p-4">
                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{t.label}</p>
                    <p className={cn('text-lg font-black mt-1', t.cls)}>{fmt(t.value)}</p>
                    {t.sub && <p className="text-[10px] text-muted-foreground">{t.sub}</p>}
                  </div>
                ))}
              </div>

              {/* Payment */}
              {open.length > 0 && (
                <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-black flex items-center gap-2">
                      <Wallet className="w-4 h-4 text-primary" />
                      {receiving ? 'Receive a payment' : 'Make a payment'}
                    </p>
                    <label className="flex items-center gap-2 text-xs font-bold text-muted-foreground cursor-pointer">
                      <input type="checkbox" checked={manual} onChange={(e) => { setManual(e.target.checked); setManualAmounts({}); }} />
                      Choose the amount for each credit
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-end">
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Amount</label>
                      {manual ? (
                        <div className={cn(inputCls, 'bg-muted/30 font-bold')}>{fmt(manualTotal)}</div>
                      ) : (
                        <div className="flex gap-2">
                          <input type="number" min="0" step="0.01" className={inputCls} placeholder="0.00"
                            value={amountText} onChange={(e) => setAmountText(e.target.value)} />
                          <Button variant="outline" size="sm" className="h-auto rounded-xl text-xs shrink-0"
                            onClick={() => setAmountText(String(outstanding))}>All {fmt(outstanding)}</Button>
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Paid by</label>
                      <div className="flex rounded-xl border border-border/50 p-1 bg-background">
                        {(['cash', 'bank'] as const).map((m) => (
                          <button key={m} type="button" onClick={() => setMethod(m)}
                            className={cn('px-3 h-7 rounded-lg text-xs font-bold capitalize', method === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>
                    {method === 'bank' ? (
                      <div>
                        <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Bank account</label>
                        <select className={inputCls} value={bankUuid} onChange={(e) => setBankUuid(e.target.value)}>
                          <option value="">Select bank…</option>
                          {banks.map((b) => <option key={b.uuid} value={b.uuid}>{b.bank_name} — {b.account_number}</option>)}
                        </select>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Note</label>
                        <input className={inputCls} maxLength={200} placeholder="optional" value={note} onChange={(e) => setNote(e.target.value)} />
                      </div>
                    )}
                  </div>
                  {method === 'bank' && (
                    <input className={inputCls} maxLength={200} placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
                  )}

                  {/* What the payment does */}
                  <div className="rounded-xl border border-border/40 bg-background overflow-hidden">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-muted/20 text-[10px] uppercase tracking-widest text-muted-foreground">
                          <th className="px-3 py-2 text-left">Credit</th>
                          <th className="px-3 py-2 text-left">Bill</th>
                          <th className="px-3 py-2 text-left">Due</th>
                          <th className="px-3 py-2 text-right">Left now</th>
                          <th className="px-3 py-2 text-right">This payment</th>
                          <th className="px-3 py-2 text-right">Left after</th>
                        </tr>
                      </thead>
                      <tbody>
                        {open.map((c) => {
                          const part = plan[c.uuid] ?? 0;
                          const after = cents(c.remaining - part);
                          return (
                            <tr key={c.uuid} className={cn('border-t border-border/20', part > 0 && 'bg-emerald-500/5')}>
                              <td className="px-3 py-1.5 font-mono font-bold">{c.credit_code}</td>
                              <td className="px-3 py-1.5 font-mono text-muted-foreground">{c.bill_no || '—'}</td>
                              <td className={cn('px-3 py-1.5', c.overdue && 'text-rose-600 font-bold')}>{fmtDate(c.due_date)}</td>
                              <td className="px-3 py-1.5 text-right">{fmt(c.remaining)}</td>
                              <td className="px-3 py-1.5 text-right">
                                {manual ? (
                                  <input type="number" min="0" step="0.01" max={c.remaining}
                                    className="w-24 text-right bg-background border border-border/50 rounded-lg px-2 py-0.5"
                                    value={manualAmounts[c.uuid] ?? ''} placeholder="0.00"
                                    onChange={(e) => setManualAmounts((m) => ({ ...m, [c.uuid]: e.target.value }))} />
                                ) : (
                                  <span className={cn('font-bold', part > 0 ? 'text-emerald-600' : 'text-muted-foreground')}>
                                    {part > 0 ? fmt(part) : '—'}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-1.5 text-right font-bold">
                                {after <= 0 && part > 0 ? <span className="text-emerald-600">Settled</span> : fmt(Math.max(0, after))}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {!manual && (
                    <p className="text-[11px] text-muted-foreground">The oldest credits are paid first. Tick the box above to choose yourself.</p>
                  )}

                  <div className="flex items-center justify-between gap-3">
                    <p className={cn('text-xs font-bold', error ? 'text-rose-600' : 'text-muted-foreground')}>
                      {error || (amount > 0 ? `Left to ${receiving ? 'collect' : 'pay'} after this: ${fmt(cents(outstanding - amount))}` : '')}
                    </p>
                    <Button onClick={submit} disabled={!ready || pay.isPending} className="gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white">
                      {pay.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      {receiving ? 'Receive' : 'Pay'} {fmt(amount)}
                    </Button>
                  </div>
                </div>
              )}

              {/* Credits */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm font-black">Credits</p>
                  <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                    <input type="checkbox" checked={showSettled} onChange={(e) => setShowSettled(e.target.checked)} />
                    Show settled ones too ({credits.length - open.length})
                  </label>
                </div>
                <div className="rounded-2xl border border-border/40 overflow-hidden">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-muted/20 text-[10px] uppercase tracking-widest text-muted-foreground">
                        <th className="w-6" />
                        <th className="px-3 py-2 text-left">Credit</th>
                        <th className="px-3 py-2 text-left">Bill</th>
                        <th className="px-3 py-2 text-left">Date</th>
                        <th className="px-3 py-2 text-left">Due</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                        <th className="px-3 py-2 text-right">Paid</th>
                        <th className="px-3 py-2 text-right">Left</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.length === 0 && (
                        <tr><td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">Nothing open: everything is paid.</td></tr>
                      )}
                      {shown.map((c) => (
                        <Fragment key={c.uuid}>
                          <tr className={cn('border-t border-border/20 cursor-pointer hover:bg-muted/10', c.overdue && 'bg-rose-500/5')}
                            onClick={() => setExpanded(expanded === c.uuid ? null : c.uuid)}>
                            <td className="pl-3 text-muted-foreground">
                              {c.payments.length > 0 && (expanded === c.uuid ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />)}
                            </td>
                            <td className="px-3 py-2 font-mono font-bold">{c.credit_code}</td>
                            <td className="px-3 py-2 font-mono text-muted-foreground">{c.bill_no || '—'}</td>
                            <td className="px-3 py-2">{fmtDate(c.start_date)}</td>
                            <td className={cn('px-3 py-2', c.overdue && 'text-rose-600 font-bold')}>
                              {fmtDate(c.due_date)}{c.overdue && <span className="ml-1 text-[9px] font-black">OVERDUE</span>}
                            </td>
                            <td className="px-3 py-2 text-right">{fmt(Number(c.amount))}</td>
                            <td className="px-3 py-2 text-right text-emerald-600">{c.paid > 0 ? fmt(c.paid) : '—'}</td>
                            <td className="px-3 py-2 text-right font-black">
                              {c.remaining > 0 ? fmt(c.remaining) : <span className="text-emerald-600">Settled</span>}
                            </td>
                          </tr>
                          {expanded === c.uuid && c.payments.map((p) => (
                            <tr key={p.uuid} className="bg-muted/10 text-muted-foreground">
                              <td />
                              <td colSpan={3} className="px-3 py-1.5 pl-6">↳ {fmtDate(p.paid_at)} {p.payment_method ? `· ${p.payment_method}` : ''} {p.remarks ? `· ${p.remarks}` : ''}</td>
                              <td colSpan={3} />
                              <td className="px-3 py-1.5 text-right text-emerald-600 font-bold">{fmt(Number(p.amount))}</td>
                            </tr>
                          ))}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Payment history */}
              <div>
                <p className="text-sm font-black mb-2">Payment history</p>
                {payments.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No payments yet.</p>
                ) : (
                  <div className="rounded-2xl border border-border/40 divide-y divide-border/20 max-h-72 overflow-y-auto">
                    {payments.map((p) => (
                      <div key={p.uuid} className="flex items-center justify-between px-3 py-2 text-xs">
                        <div>
                          <span className="font-bold">{fmtDate(p.paid_at)}</span>
                          <span className="text-muted-foreground"> · {p.credit_code}{p.payment_method ? ` · ${p.payment_method}` : ''}{p.remarks ? ` · ${p.remarks}` : ''}</span>
                        </div>
                        <span className="font-black text-emerald-600">{fmt(Number(p.amount))}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
