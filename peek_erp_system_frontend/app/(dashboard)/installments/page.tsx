'use client';

import { Pagination } from '@/components/ui/Pagination';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CreditCard, Search, RefreshCcw, ChevronRight,
  CheckCircle2, AlertTriangle, XCircle, Clock, Banknote,
  User, Package, Loader2, X, Printer,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { useBusinessStore } from '@/store/business.store';
import {
  useInstallmentContracts,
  useInstallmentContract,
  useUpdateContractStatus,
} from '@/hooks/useInstallments';
import { usePrintContext } from '@/hooks/usePrintContext';
import { printInstallmentReceipt } from '@/utils/printDocument';
import { PaymentModal } from './PaymentModal';

const fmt = (n: number) =>
  new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n ?? 0);

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { cls: string; label: string; icon: React.ElementType }> = {
    active:    { cls: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400', label: 'Active', icon: Clock },
    completed: { cls: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400', label: 'Completed', icon: CheckCircle2 },
    defaulted: { cls: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-400', label: 'Defaulted', icon: AlertTriangle },
    cancelled: { cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/40 dark:text-slate-400', label: 'Cancelled', icon: XCircle },
    pending:   { cls: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400', label: 'Pending', icon: Clock },
    paid:      { cls: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400', label: 'Paid', icon: CheckCircle2 },
    partial:   { cls: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400', label: 'Partly paid', icon: Clock },
    overdue:   { cls: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-400', label: 'Overdue', icon: AlertTriangle },
  };
  const { cls, label, icon: Icon } = map[status] ?? map.active;
  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-black uppercase tracking-wide', cls)}>
      <Icon className="w-2.5 h-2.5" />{label}
    </span>
  );
}

// ── Contract Detail Panel ──────────────────────────────────────────────────────

function ContractDetailPanel({ uuid, onClose }: { uuid: string; onClose: () => void }) {
  const { data: contract, isLoading } = useInstallmentContract(uuid);
  const updateStatus = useUpdateContractStatus();
  const [paying, setPaying] = useState(false);
  const { ctx } = usePrintContext();

  if (isLoading) return (
    <div className="flex items-center justify-center h-40">
      <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
    </div>
  );
  if (!contract) return null;

  const paidCount = contract.payments?.filter((p) => p.status === 'paid').length ?? 0;
  const totalPayments = contract.payments?.length ?? 0;
  const progress = totalPayments > 0 ? (paidCount / totalPayments) * 100 : 0;

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ scale: 0.96 }} animate={{ scale: 1 }} exit={{ scale: 0.96 }}
        className="bg-background rounded-2xl border border-border w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-border">
          <div>
            <h3 className="text-base font-black">{contract.contract_code}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {contract.customer?.name ?? 'Walk-in'} · {contract.product?.name ?? 'Product'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={contract.status} />
            <button onClick={onClose} className="text-muted-foreground hover:text-foreground ml-2">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-6 space-y-6">
          {/* Summary cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'Full Price', val: fmt(contract.selling_price), color: 'text-foreground' },
              { label: 'Down Payment', val: fmt(contract.down_payment), color: 'text-blue-600' },
              { label: 'Monthly EMI', val: fmt(contract.monthly_payment), color: 'text-violet-600' },
              { label: 'Total Payable', val: fmt(contract.total_payable), color: 'text-primary' },
            ].map(({ label, val, color }) => (
              <div key={label} className="rounded-xl bg-muted/40 border border-border/50 p-3 text-center">
                <p className={cn('text-base font-black tabular-nums', color)}>{val}</p>
                <p className="text-[9px] text-muted-foreground uppercase font-bold tracking-wide mt-0.5">{label}</p>
              </div>
            ))}
          </div>

          {/* Progress */}
          <div>
            <div className="flex justify-between text-xs mb-2">
              <span className="text-muted-foreground font-bold">{paidCount}/{totalPayments} installments paid</span>
              <span className="font-bold text-primary">{progress.toFixed(0)}%</span>
            </div>
            <div className="h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {/* What is owed today */}
          {contract.due && (
            <div className="rounded-xl border border-border p-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-muted-foreground">To pay now</p>
                  <p className={cn('text-2xl font-bold tabular-nums', contract.due.arrears_count > 0 && 'text-red-600 dark:text-red-400')}>{fmt(contract.due.due_now)}</p>
                </div>
                <button
                  onClick={() => setPaying(true)}
                  className="flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
                >
                  <Banknote className="h-4 w-4" /> Receive payment
                </button>
              </div>
              <dl className="mt-3 grid gap-x-6 gap-y-1 border-t border-border pt-3 text-sm sm:grid-cols-2">
                {[
                  contract.due.arrears_count > 0 && [`Arrears, ${contract.due.arrears_count} instalment${contract.due.arrears_count > 1 ? 's' : ''}`, contract.due.arrears],
                  contract.due.interest > 0 && ['Arrears interest', contract.due.interest],
                  contract.due.tax > 0 && ['Special tax on the interest', contract.due.tax],
                  contract.due.this_month > 0 && ['This month', contract.due.this_month],
                  ['Everything left', contract.due.total_left],
                ].filter((x): x is [string, number] => Boolean(x)).map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-semibold tabular-nums">{fmt(value)}</dd>
                  </div>
                ))}
              </dl>
              {contract.due.arrears_count > 0 && contract.arrears_rules && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Interest: {contract.arrears_rules.monthlyRate}% per month on the unpaid part, counted per day
                  {contract.arrears_rules.freeDays > 0 && ` after ${contract.arrears_rules.freeDays} days`}. Special tax: {contract.arrears_rules.taxRate}% of the interest.
                </p>
              )}
            </div>
          )}

          {/* Actions (if active) */}
          {contract.status === 'active' && (
            <div className="flex gap-2">
              <button
                onClick={() => updateStatus.mutate({ uuid: contract.uuid, status: 'defaulted' })}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 text-red-600 text-xs font-bold hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors"
              >
                <AlertTriangle className="w-3.5 h-3.5" /> Mark Defaulted
              </button>
              <button
                onClick={() => updateStatus.mutate({ uuid: contract.uuid, status: 'cancelled' })}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-muted-foreground text-xs font-bold hover:bg-muted/50 transition-colors"
              >
                <XCircle className="w-3.5 h-3.5" /> Cancel Contract
              </button>
            </div>
          )}

          {/* Payment schedule */}
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">
              Payment Schedule
            </p>
            <div className="space-y-1.5">
              {contract.payments?.map((p) => {
                const state = p.status === 'paid' ? 'paid' : p.when === 'arrears' ? 'overdue' : Number(p.paid_amount) > 0 ? 'partial' : 'pending';
                return (
                  <div
                    key={p.uuid}
                    className={cn(
                      'flex items-center gap-3 px-4 py-2.5 rounded-xl border text-sm',
                      state === 'paid' ? 'bg-emerald-50/50 border-emerald-200/50 dark:bg-emerald-950/20'
                        : state === 'overdue' ? 'bg-red-50/50 border-red-200/50 dark:bg-red-950/20'
                        : 'bg-background border-border/50',
                    )}
                  >
                    <span className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 bg-muted text-muted-foreground">
                      {p.payment_number}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold tabular-nums">{fmt(p.amount)}</span>
                        <StatusBadge status={state} />
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Due {p.due_date}
                        {p.overdue_days ? ` · ${p.overdue_days} day${p.overdue_days > 1 ? 's' : ''} late` : ''}
                        {p.paid_at ? ` · paid ${new Date(p.paid_at).toLocaleDateString()}` : ''}
                        {!p.paid_at && Number(p.paid_amount) > 0 ? ` · ${fmt(Number(p.paid_amount))} paid` : ''}
                      </p>
                    </div>
                    {p.left !== undefined && (
                      <div className="text-right shrink-0">
                        <p className="font-semibold tabular-nums">{fmt(p.left + (p.interest_due ?? 0) + (p.tax_due ?? 0))}</p>
                        <p className="text-xs text-muted-foreground">
                          {p.interest_due ? `with ${fmt(p.interest_due + (p.tax_due ?? 0))} interest and tax` : 'to pay'}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Receipts */}
          {!!contract.receipts?.length && (
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Receipts</p>
              <div className="divide-y divide-border/60 rounded-xl border border-border">
                {contract.receipts.map((r) => (
                  <div key={r.uuid} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold">{r.receipt_code}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(r.received_at).toLocaleDateString()} · {r.payment_method}
                        {Number(r.interest_amount) > 0 && ` · interest ${fmt(r.interest_amount)}, tax ${fmt(r.tax_amount)}`}
                        {Number(r.advance_amount) > 0 && ` · ${fmt(r.advance_amount)} for coming months`}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums">{fmt(r.amount)}</span>
                    <button
                      onClick={() => printInstallmentReceipt(contract, r, ctx)}
                      aria-label={`Print receipt ${r.receipt_code}`}
                      className="rounded-lg border border-border p-1.5 hover:bg-muted"
                    >
                      <Printer className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </motion.div>

      {/* Record payment sub-modal */}
      <AnimatePresence>
        {paying && <PaymentModal contract={contract} onClose={() => setPaying(false)} />}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────

const PAGE_SIZE = 20;

export default function InstallmentsPage() {
  const { activeBranch } = useBusinessStore();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const searchTerm = useDebouncedValue(search.trim());
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedContract, setSelectedContract] = useState<string | null>(null);

  const { data, isLoading, refetch, isRefetching } = useInstallmentContracts({
    status: statusFilter || undefined,
    search: searchTerm || undefined,
    page,
    limit: PAGE_SIZE,
  });

  const contracts = data?.contracts ?? [];
  const meta = data?.meta;


  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-muted-foreground mb-1">
            <CreditCard className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-widest">Finance</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Hire Purchase</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Manage installment contracts, track payments, and collect EMIs.
            {activeBranch && <span className="font-semibold text-foreground"> · {activeBranch.name}</span>}
          </p>
        </div>
        <button
          onClick={() => refetch()}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-border text-sm font-medium hover:bg-muted transition-all w-fit"
        >
          <RefreshCcw className={cn('w-3.5 h-3.5', isRefetching && 'animate-spin')} />
          Refresh
        </button>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Total Contracts', val: data?.summary?.total ?? 0, color: 'text-foreground' },
          { label: 'Active', val: data?.summary?.active ?? 0, color: 'text-blue-600' },
          { label: 'Completed', val: data?.summary?.completed ?? 0, color: 'text-emerald-600' },
          { label: 'Defaulted', val: data?.summary?.defaulted ?? 0, color: 'text-red-600' },
        ].map(({ label, val, color }) => (
          <div key={label} className="rounded-2xl border border-border bg-background p-4">
            <p className={cn('text-2xl font-black tabular-nums', color)}>{val}</p>
            <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/50" />
          <input
            className="w-full pl-9 pr-4 h-10 rounded-xl border border-border/50 bg-background text-sm placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30"
            placeholder="Search by contract code, customer, or product…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
        <select
          className="h-10 px-3 rounded-xl border border-border/50 bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="defaulted">Defaulted</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="flex items-center justify-center h-32">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : contracts.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center rounded-2xl border-2 border-dashed border-border/40">
          <CreditCard className="w-12 h-12 text-muted-foreground/25 mb-3" />
          <p className="text-sm font-semibold text-muted-foreground">No installment contracts found</p>
          <p className="text-xs text-muted-foreground/60 mt-1">
            Contracts are created automatically when you process a hire-purchase sale.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-border overflow-hidden">
          <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-muted/40">
              <tr>
                {['Contract', 'Customer', 'Product', 'Down Payment', 'Monthly EMI', 'To pay now', 'Progress', 'Status', ''].map((h) => (
                  <th key={h} className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground text-left">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {contracts.map((c) => {
                const paid = c.payments?.filter((p) => p.status === 'paid').length ?? 0;
                const total = c.period_months;
                return (
                  <tr key={c.uuid} className="hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-xs">{c.contract_code}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <User className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" />
                        <span className="font-medium truncate max-w-[100px]">{c.customer?.name ?? 'Walk-in'}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Package className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" />
                        <span className="truncate max-w-[120px]">{c.product?.name ?? '—'}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 tabular-nums font-bold">{fmt(c.down_payment)}</td>
                    <td className="px-4 py-3 tabular-nums">
                      <div>
                        <p className="font-bold">{fmt(c.monthly_payment)}</p>
                        <p className="text-[10px] text-muted-foreground">{c.period_months} months</p>
                      </div>
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      {c.due ? (
                        <>
                          <p className={cn('font-bold', c.due.arrears_count > 0 && 'text-red-600 dark:text-red-400')}>{fmt(c.due.due_now)}</p>
                          {c.due.arrears_count > 0 && <p className="text-[10px] text-red-600 dark:text-red-400">{c.due.overdue_days} day{c.due.overdue_days > 1 ? 's' : ''} late</p>}
                        </>
                      ) : '–'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="w-24">
                        <div className="flex justify-between text-[9px] mb-1">
                          <span className="text-muted-foreground">{paid}/{total}</span>
                          <span className="font-bold">{total > 0 ? Math.round((paid / total) * 100) : 0}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${total > 0 ? (paid / total) * 100 : 0}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => setSelectedContract(c.uuid)}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border/50 text-xs font-bold hover:bg-muted/60 transition-colors"
                      >
                        View <ChevronRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
          <Pagination page={page} limit={PAGE_SIZE} total={meta?.total ?? 0} onPage={setPage} />
        </div>
      )}

      {/* Detail modal */}
      <AnimatePresence>
        {selectedContract && (
          <ContractDetailPanel
            uuid={selectedContract}
            onClose={() => setSelectedContract(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
