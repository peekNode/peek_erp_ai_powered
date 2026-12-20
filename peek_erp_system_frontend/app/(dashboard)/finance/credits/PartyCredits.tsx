'use client';

import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, CheckCircle2, Phone, User, Truck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';
import { useBanks, usePartyCredits, usePayParty } from '@/hooks/useFinance';
import { PartyCredit, PartyPaymentResult } from '@/types/finance.types';

const fmt = (n: number) =>
  new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0);

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

const cents = (v: number) => Math.round(v * 100) / 100;

const inputCls =
  'w-full bg-background border border-border/50 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition-all';

/** First come, first served: the oldest bill first (the server pays in the same order) */
const billOrder = (a: PartyCredit, b: PartyCredit) =>
  String(a.start_date).localeCompare(String(b.start_date)) ||
  String(a.created_at ?? a.createdAt ?? '').localeCompare(String(b.created_at ?? b.createdAt ?? ''));

/** The bill number, or the credit code when the credit was not made from a bill */
const billName = (c: { bill_no?: string | null; credit_code: string }) => c.bill_no || c.credit_code;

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

  // a supplier can have both: money the shop owes them, and money they owe the shop
  const [kindChoice, setKindChoice] = useState<Kind | null>(null);
  const kind: Kind =
    kindChoice ?? (data && data.receivable.count === 0 && data.payable.count > 0 ? 'payable' : 'receivable');
  const both = !!data && data.receivable.count > 0 && data.payable.count > 0;
  const receiving = kind === 'receivable';

  const bills = useMemo(
    () => (data?.credits ?? []).filter((c) => c.credit_type === kind).sort(billOrder),
    [data, kind],
  );
  const open = useMemo(() => bills.filter((c) => c.remaining > 0), [bills]);
  const outstanding = cents(open.reduce((s, c) => s + c.remaining, 0));

  const [showPaid, setShowPaid] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [amountText, setAmountText] = useState('');
  const [method, setMethod] = useState<'cash' | 'bank'>('cash');
  const [bankUuid, setBankUuid] = useState('');
  const [note, setNote] = useState('');
  const [done, setDone] = useState<PartyPaymentResult | null>(null);

  const amount = cents(Number(amountText) || 0);

  // first come, first served: each bill takes what it can until the amount runs out
  const plan = useMemo(() => {
    const out: Record<string, number> = {};
    let left = amount;
    for (const c of open) {
      const take = cents(Math.max(0, Math.min(left, c.remaining)));
      out[c.uuid] = take;
      left = cents(left - take);
    }
    return out;
  }, [open, amount]);

  const after = open
    .map((c) => ({ c, left: cents(c.remaining - (plan[c.uuid] ?? 0)) }))
    .filter((x) => x.left > 0);
  const balanceAfter = cents(outstanding - amount);
  // the bill this payment ends in part-way, e.g. 500 left in bill 3
  const stopsAt = after.find((x) => (plan[x.c.uuid] ?? 0) > 0);

  const error =
    amount > outstanding
      ? `The balance is only ${fmt(outstanding)}`
      : amount > 0 && method === 'bank' && !bankUuid
        ? 'Choose the bank account'
        : '';
  const ready = amount > 0 && !error;

  const submit = async () => {
    if (!ready) return;
    const result = await pay.mutateAsync({
      amount,
      credit_type: kind,
      ledger_type: method,
      ...(method === 'bank' ? { bank_uuid: bankUuid } : {}),
      ...(note.trim() ? { remarks: note.trim() } : {}),
    });
    setDone(result);
    setAmountText('');
    setNote('');
    refetch();
  };

  const rows = showPaid ? bills : open;
  const payments = (data?.payments ?? []).filter((p) => p.credit_type === kind);
  const billOf = new Map(bills.map((c) => [c.credit_code, billName(c)]));
  const name = data?.party.name || party.name || 'Unknown party';
  const PartyIcon = party.type === 'supplier' ? Truck : User;
  const th = 'px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground';

  if (typeof document === 'undefined') return null;
  // on <body>, so no page container can keep it under the top bar
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-3xl max-h-[92vh] bg-card border border-border/50 rounded-2xl shadow-2xl flex flex-col">
        {/* Customer */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-border/40">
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
          <div className="ml-auto text-right">
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              {receiving ? 'Credit balance' : 'We owe'}
            </p>
            <p className="text-xl font-black text-primary">{fmt(outstanding)}</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-muted/40 flex items-center justify-center hover:bg-muted/70 shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {isLoading ? (
            <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          ) : isError || !data ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              Could not load this party. <button className="text-primary font-bold" onClick={() => refetch()}>Try again</button>
            </div>
          ) : (
            <>
              {both && (
                <div className="inline-flex rounded-xl border border-border/50 p-1">
                  {(['receivable', 'payable'] as Kind[]).map((k) => (
                    <button key={k} onClick={() => { setKindChoice(k); setAmountText(''); setDone(null); }}
                      className={cn('px-3 h-8 rounded-lg text-xs font-bold', kind === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
                      {k === 'receivable' ? 'They owe us' : 'We owe them'}
                    </button>
                  ))}
                </div>
              )}

              {/* Bills */}
              <div className="rounded-xl border border-border/40 overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-muted/20">
                    <tr>
                      <th className={cn(th, 'text-left')}>Bill</th>
                      <th className={cn(th, 'text-left')}>Date</th>
                      <th className={cn(th, 'text-right')}>Amount</th>
                      <th className={cn(th, 'text-right')}>Balance</th>
                      {amount > 0 && <th className={cn(th, 'text-right')}>This payment</th>}
                      {amount > 0 && <th className={cn(th, 'text-right')}>Balance after</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 && (
                      <tr><td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">No credit balance: every bill is paid.</td></tr>
                    )}
                    {rows.map((c) => {
                      const part = plan[c.uuid] ?? 0;
                      const left = cents(c.remaining - part);
                      return (
                        <tr key={c.uuid} className={cn('border-t border-border/20', part > 0 && 'bg-emerald-500/5', c.remaining === 0 && 'text-muted-foreground')}>
                          <td className="px-3 py-2">
                            <span className="font-mono font-bold">{billName(c)}</span>
                            {c.overdue && <span className="ml-2 text-[9px] font-black text-rose-600 bg-rose-500/10 px-1 py-0.5 rounded">OVERDUE</span>}
                          </td>
                          <td className="px-3 py-2">{fmtDate(c.start_date)}</td>
                          <td className="px-3 py-2 text-right">{fmt(Number(c.amount))}</td>
                          <td className="px-3 py-2 text-right font-bold">
                            {c.remaining > 0 ? fmt(c.remaining) : <span className="text-emerald-600">Paid</span>}
                          </td>
                          {amount > 0 && (
                            <td className="px-3 py-2 text-right font-bold text-emerald-600">{part > 0 ? `− ${fmt(part)}` : ''}</td>
                          )}
                          {amount > 0 && (
                            <td className="px-3 py-2 text-right font-black">
                              {c.remaining === 0 ? '' : left === 0 ? <span className="text-emerald-600">Settled</span> : fmt(left)}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                  {open.length > 0 && (
                    <tfoot>
                      <tr className="border-t border-border/40 bg-muted/10 font-black">
                        <td className="px-3 py-2" colSpan={3}>Total</td>
                        <td className="px-3 py-2 text-right">{fmt(outstanding)}</td>
                        {amount > 0 && <td className="px-3 py-2 text-right text-emerald-600">− {fmt(amount)}</td>}
                        {amount > 0 && <td className="px-3 py-2 text-right text-primary">{fmt(Math.max(0, balanceAfter))}</td>}
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
              {bills.length > open.length && (
                <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer w-fit">
                  <input type="checkbox" checked={showPaid} onChange={(e) => setShowPaid(e.target.checked)} />
                  Show paid bills too ({bills.length - open.length})
                </label>
              )}

              {/* What the last payment did */}
              {done && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
                  <p className="font-black text-emerald-700 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" /> {fmt(done.amount)} {receiving ? 'received' : 'paid'}
                  </p>
                  <ul className="mt-1 text-xs space-y-0.5">
                    {done.allocations.map((a) => (
                      <li key={a.credit_uuid}>
                        {billOf.get(a.credit_code) ?? a.credit_code}: {fmt(a.amount)}
                        {a.remaining === 0 ? ' — settled' : ` — ${fmt(a.remaining)} left`}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1 text-xs font-bold">Credit balance now: {fmt(done.outstanding_after)}</p>
                </div>
              )}

              {/* Payment */}
              {open.length > 0 && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end">
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">
                        {receiving ? 'Amount received' : 'Amount paid'}
                      </label>
                      <div className="flex gap-2">
                        <input type="number" min="0" step="0.01" autoFocus className={cn(inputCls, 'text-base font-bold')} placeholder="0.00"
                          value={amountText} onChange={(e) => { setAmountText(e.target.value); setDone(null); }} />
                        <Button variant="outline" size="sm" className="h-auto rounded-xl text-xs shrink-0"
                          onClick={() => { setAmountText(String(outstanding)); setDone(null); }}>Full {fmt(outstanding)}</Button>
                      </div>
                    </div>
                    <div className="flex rounded-xl border border-border/50 p-1 bg-background">
                      {(['cash', 'bank'] as const).map((m) => (
                        <button key={m} type="button" onClick={() => setMethod(m)}
                          className={cn('px-4 h-8 rounded-lg text-xs font-bold capitalize', method === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className={cn('grid gap-3', method === 'bank' && 'sm:grid-cols-2')}>
                    {method === 'bank' && (
                      <select className={inputCls} value={bankUuid} onChange={(e) => setBankUuid(e.target.value)}>
                        <option value="">Select bank account…</option>
                        {banks.map((b) => <option key={b.uuid} value={b.uuid}>{b.bank_name} — {b.account_number}</option>)}
                      </select>
                    )}
                    <input className={inputCls} maxLength={200} placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className={cn('text-sm', error ? 'text-rose-600 font-bold' : 'text-muted-foreground')}>
                      {error ||
                        (amount > 0
                          ? after.length === 0
                            ? 'All bills will be settled.'
                            : <>Credit left: <b className="text-foreground">{fmt(balanceAfter)}</b>
                                {stopsAt && <> · {fmt(stopsAt.left)} left in {billName(stopsAt.c)}</>}</>
                          : 'The oldest bill is paid first.')}
                    </p>
                    <Button onClick={submit} disabled={!ready || pay.isPending} className="gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white">
                      {pay.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      {receiving ? 'Receive' : 'Pay'} {fmt(amount)}
                    </Button>
                  </div>
                </div>
              )}

              {/* Earlier payments */}
              {payments.length > 0 && (
                <div>
                  <button className="text-xs font-bold text-primary" onClick={() => setShowHistory((v) => !v)}>
                    {showHistory ? 'Hide' : 'Show'} earlier payments ({payments.length})
                  </button>
                  {showHistory && (
                    <div className="mt-2 rounded-xl border border-border/40 divide-y divide-border/20 max-h-60 overflow-y-auto">
                      {payments.map((p) => (
                        <div key={p.uuid} className="flex items-center justify-between px-3 py-2 text-xs">
                          <span>
                            <b>{fmtDate(p.paid_at)}</b>
                            <span className="text-muted-foreground"> · {billOf.get(p.credit_code) ?? p.credit_code}
                              {p.payment_method ? ` · ${p.payment_method}` : ''}{p.remarks ? ` · ${p.remarks}` : ''}</span>
                          </span>
                          <b className="text-emerald-600">{fmt(Number(p.amount))}</b>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
