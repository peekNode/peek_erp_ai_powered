'use client';

import { useState } from 'react';
import {
  Banknote,
  Plus,
  Loader2,
  AlertTriangle,
  RefreshCcw,
  ReceiptText,
  TrendingUp,
  TrendingDown,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageContainer } from '@/components/layout/PageContainer';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { cn } from '@/utils/cn';
import { useCashTransactions, useCreateCashTx } from '@/hooks/useFinance';
import { CreateCashTxPayload } from '@/types/finance.types';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (n: number) =>
  new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

const fmtDate = (d: string | null | undefined) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
};

// ─── Shared UI atoms ──────────────────────────────────────────────────────────

function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 rounded-xl bg-muted/30 animate-pulse" />
      ))}
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="py-16 flex flex-col items-center gap-3 text-muted-foreground">
      <ReceiptText className="w-10 h-10 opacity-20" />
      <p className="text-sm font-medium">{message}</p>
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="py-16 flex flex-col items-center gap-3 text-muted-foreground">
      <AlertTriangle className="w-10 h-10 text-destructive/40" />
      <p className="text-sm font-medium">Failed to load transactions</p>
      <Button variant="outline" size="sm" onClick={onRetry} className="gap-2">
        <RefreshCcw className="w-3.5 h-3.5" /> Retry
      </Button>
    </div>
  );
}

function Modal({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: React.ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg bg-card rounded-2xl border border-border/50 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/40">
          <h3 className="font-black text-sm">{title}</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-muted/40 flex items-center justify-center hover:bg-muted/70 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

const inputCls = 'w-full bg-background border border-border/50 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition-all';
const selectCls = 'w-full bg-background border border-border/50 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all';

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-1.5">
        {label} {required && <span className="text-destructive">*</span>}
      </label>
      {children}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

const PAGE_SIZE = 20;

export default function CashPage() {
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);

  const { data, isLoading, isError, refetch } = useCashTransactions({
    page,
    limit: PAGE_SIZE,
    ...(typeFilter && { transaction_type: typeFilter }),
  });
  const transactions = data?.transactions ?? [];
  const balance = data?.total_cash_available ?? 0;

  const createTx = useCreateCashTx();
  const [cf, setCf] = useState<Partial<CreateCashTxPayload>>({ transaction_type: 'out' });

  const handleCreate = async () => {
    if (!cf.amount || !cf.reason || !cf.transaction_type) return;
    await createTx.mutateAsync(cf as CreateCashTxPayload);
    setCreateOpen(false);
    setCf({ transaction_type: 'out' });
  };

  const totalIn = data?.summary?.total_in ?? 0;
  const totalOut = data?.summary?.total_out ?? 0;

  return (
    <PageContainer>
      <PageHeader
        title="Cash Transactions"
        description="Record and monitor all cash inflows and outflows for your business."
        actions={
          <Button onClick={() => setCreateOpen(true)} className="gap-2 rounded-xl">
            <Plus className="w-4 h-4" /> Record Transaction
          </Button>
        }
      />

      {/* Summary bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className={cn(
          'rounded-2xl border p-4 flex items-center gap-3',
          balance >= 0 ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-rose-500/30 bg-rose-500/5',
        )}>
          <Banknote className={cn('w-8 h-8 rounded-xl p-1.5 flex-shrink-0', balance >= 0 ? 'text-emerald-600 bg-emerald-500/10' : 'text-rose-600 bg-rose-500/10')} />
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Net Cash Balance</p>
            <p className={cn('text-lg font-black', balance >= 0 ? 'text-emerald-600' : 'text-rose-600')}>{fmt(balance)}</p>
          </div>
        </div>
        <div className="rounded-2xl border border-border/40 bg-card p-4 flex items-center gap-3">
          <TrendingUp className="w-8 h-8 text-emerald-600 bg-emerald-500/10 rounded-xl p-1.5 flex-shrink-0" />
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Total In</p>
            <p className="text-lg font-black text-emerald-600">+{fmt(totalIn)}</p>
          </div>
        </div>
        <div className="rounded-2xl border border-border/40 bg-card p-4 flex items-center gap-3">
          <TrendingDown className="w-8 h-8 text-rose-600 bg-rose-500/10 rounded-xl p-1.5 flex-shrink-0" />
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Total Out</p>
            <p className="text-lg font-black text-rose-600">-{fmt(totalOut)}</p>
          </div>
        </div>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-2 mb-4">
        <select className={cn(selectCls, 'w-36')} value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}>
          <option value="">All Types</option>
          <option value="in">Cash In</option>
          <option value="out">Cash Out</option>
        </select>
        {typeFilter && (
          <Button variant="outline" size="sm" onClick={() => { setTypeFilter(''); setPage(1); }} className="gap-1.5 rounded-xl">
            <X className="w-3 h-3" /> Clear
          </Button>
        )}
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-border/40 overflow-hidden bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[600px]">
            <thead>
              <tr className="border-b border-border/30 bg-muted/20">
                {['Code', 'Date', 'Type', 'Party', 'Reason', 'Amount'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-widest text-muted-foreground">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={6}><SkeletonRows rows={6} /></td></tr>
              ) : isError ? (
                <tr><td colSpan={6}><ErrorState onRetry={refetch} /></td></tr>
              ) : transactions.length === 0 ? (
                <tr><td colSpan={6}><EmptyState message="No cash transactions found" /></td></tr>
              ) : (
                transactions.map((t) => (
                  <tr key={t.uuid} className="border-b border-border/20 hover:bg-muted/10 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs font-bold">{t.transaction_code}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{fmtDate(t.created_at ?? t.createdAt)}</td>
                    <td className="px-4 py-3">
                      <span className={cn('text-[10px] font-black px-2 py-0.5 rounded-full border',
                        t.transaction_type === 'in'
                          ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                          : 'bg-rose-500/10 text-rose-600 border-rose-500/20',
                      )}>
                        {t.transaction_type === 'in' ? 'In' : 'Out'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs capitalize text-muted-foreground">{t.connected_party_type ?? '—'}</td>
                    <td className="px-4 py-3 text-xs max-w-[200px] truncate">{t.reason}</td>
                    <td className={cn('px-4 py-3 text-sm font-black', t.transaction_type === 'in' ? 'text-emerald-600' : 'text-rose-600')}>
                      {t.transaction_type === 'in' ? '+' : '-'}{fmt(Number(t.amount))}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} limit={PAGE_SIZE} total={data?.meta?.total ?? 0} onPage={setPage} />
      </div>

      {/* Record Transaction Modal */}
      <Modal title="Record Cash Transaction" open={createOpen} onClose={() => setCreateOpen(false)}>
        <Field label="Type" required>
          <select className={selectCls} value={cf.transaction_type} onChange={(e) => setCf({ ...cf, transaction_type: e.target.value as 'in' | 'out' })}>
            <option value="in">Cash In (Inflow)</option>
            <option value="out">Cash Out (Outflow)</option>
          </select>
        </Field>
        <Field label="Amount" required>
          <input type="number" min="0.01" step="0.01" className={inputCls} value={cf.amount ?? ''} onChange={(e) => setCf({ ...cf, amount: parseFloat(e.target.value) })} />
        </Field>
        <Field label="Reason" required>
          <input type="text" className={inputCls} placeholder="Description of this transaction" value={cf.reason ?? ''} onChange={(e) => setCf({ ...cf, reason: e.target.value })} />
        </Field>
        <Field label="Party Type">
          <select className={selectCls} value={cf.connected_party_type ?? ''} onChange={(e) => setCf({ ...cf, connected_party_type: (e.target.value || undefined) as typeof cf.connected_party_type })}>
            <option value="">None</option>
            <option value="supplier">Supplier</option>
            <option value="customer">Customer</option>
            <option value="employee">Employee</option>
            <option value="other">Other</option>
          </select>
        </Field>
        <Button className="w-full gap-2 rounded-xl" onClick={handleCreate} disabled={createTx.isPending}>
          {createTx.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          Record Transaction
        </Button>
      </Modal>
    </PageContainer>
  );
}
