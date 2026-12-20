'use client';

import { useState } from 'react';
import {
  CreditCard,
  Plus,
  Loader2,
  AlertTriangle,
  RefreshCcw,
  CheckCircle2,
  ReceiptText,
  CalendarDays,
  X,
  Search,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageContainer } from '@/components/layout/PageContainer';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { cn } from '@/utils/cn';
import { useCredits, useBanks, useCreateCredit, usePayCredit } from '@/hooks/useFinance';
import { Credit, CreateCreditPayload, PayCreditPayload } from '@/types/finance.types';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { PartyCredits } from './PartyCredits';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (n: number) =>
  new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

const fmtDate = (d: string | null | undefined) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
};

const isOverdue = (due_date: string, status: string) =>
  status !== 'settled' && new Date(due_date) < new Date();

const outstandingAmount = (credit: Credit) => {
  const paid = (credit.payments ?? []).reduce((s, p) => s + Number(p.amount), 0);
  return Math.max(0, Number(credit.amount) - paid);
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
      <p className="text-sm font-medium">Failed to load credits</p>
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

const STATUS_CONFIG: Record<string, { label: string; cls: string }> = {
  active:         { label: 'Active',   cls: 'bg-blue-500/10 text-blue-600 border-blue-500/20' },
  partially_paid: { label: 'Partial',  cls: 'bg-amber-500/10 text-amber-600 border-amber-500/20' },
  settled:        { label: 'Settled',  cls: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' },
  overdue:        { label: 'Overdue',  cls: 'bg-rose-500/10 text-rose-600 border-rose-500/20' },
};

function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] ?? { label: status, cls: 'bg-muted/40 text-muted-foreground border-border/30' };
  return <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-black border', cfg.cls)}>{cfg.label}</span>;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

const PAGE_SIZE = 20;

export default function CreditsPage() {
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<Credit | null>(null);
  const [partyOpen, setPartyOpen] = useState<{ type: string; uuid: string; name?: string | null } | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);

  const params = {
    page,
    limit: PAGE_SIZE,
    ...(statusFilter && { status: statusFilter }),
    ...(typeFilter && { credit_type: typeFilter }),
    ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
  };

  const { data, isLoading, isError, refetch } = useCredits(params);
  const { data: bankData } = useBanks();
  const banks = bankData?.banks ?? [];
  const credits = data?.credits ?? [];

  const createCredit = useCreateCredit();
  const payCredit = usePayCredit();

  const [cf, setCf] = useState<Partial<CreateCreditPayload>>({
    credit_type: 'payable',
    connected_party_type: 'supplier',
    start_date: new Date().toISOString().split('T')[0],
  });
  const [pf, setPf] = useState<Partial<PayCreditPayload>>({ ledger_type: 'cash' });

  const handleCreate = async () => {
    if (!cf.amount || !cf.connected_party_uuid || !cf.start_date || !cf.due_date) return;
    await createCredit.mutateAsync(cf as CreateCreditPayload);
    setCreateOpen(false);
    setCf({ credit_type: 'payable', connected_party_type: 'supplier', start_date: new Date().toISOString().split('T')[0] });
  };

  const handlePay = async () => {
    if (!payTarget || !pf.amount || !pf.ledger_type) return;
    await payCredit.mutateAsync({ uuid: payTarget.uuid, payload: pf as PayCreditPayload });
    setPayTarget(null);
    setPf({ ledger_type: 'cash' });
  };

  const overdueCount = data?.summary?.overdue_count ?? 0;
  const totalOutstanding = data?.summary?.outstanding ?? 0;

  return (
    <PageContainer>
      <PageHeader
        title="Credits"
        description="Track payables and receivables, record payments, and settle outstanding balances."
        actions={
          <Button onClick={() => setCreateOpen(true)} className="gap-2 rounded-xl">
            <Plus className="w-4 h-4" /> New Credit
          </Button>
        }
      />

      {/* Summary bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="rounded-2xl border border-border/40 bg-card p-4 flex items-center gap-3">
          <CreditCard className="w-8 h-8 text-blue-600 bg-blue-500/10 rounded-xl p-1.5 flex-shrink-0" />
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Total Records</p>
            <p className="text-lg font-black">{data?.meta?.total ?? 0}</p>
          </div>
        </div>
        <div className="rounded-2xl border border-border/40 bg-card p-4 flex items-center gap-3">
          <CalendarDays className={cn('w-8 h-8 rounded-xl p-1.5 flex-shrink-0', overdueCount > 0 ? 'text-rose-600 bg-rose-500/10' : 'text-muted-foreground bg-muted/30')} />
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Overdue</p>
            <p className={cn('text-lg font-black', overdueCount > 0 ? 'text-rose-600' : '')}>{overdueCount}</p>
          </div>
        </div>
        <div className="rounded-2xl border border-border/40 bg-card p-4 flex items-center gap-3">
          <ReceiptText className="w-8 h-8 text-primary bg-primary/10 rounded-xl p-1.5 flex-shrink-0" />
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Total Outstanding</p>
            <p className="text-lg font-black text-primary">{fmt(totalOutstanding)}</p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className={cn(selectCls, 'w-36')}>
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="partially_paid">Partial</option>
          <option value="settled">Settled</option>
        </select>
        <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }} className={cn(selectCls, 'w-36')}>
          <option value="">All Types</option>
          <option value="payable">Payable</option>
          <option value="receivable">Receivable</option>
        </select>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <input className={cn(inputCls, 'pl-9')} placeholder="Customer or supplier name, phone…"
            value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        </div>
        {(statusFilter || typeFilter || search) && (
          <Button variant="outline" size="sm" onClick={() => { setStatusFilter(''); setTypeFilter(''); setSearch(''); setPage(1); }} className="gap-1.5 rounded-xl">
            <X className="w-3 h-3" /> Clear
          </Button>
        )}
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-border/40 overflow-hidden bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[750px]">
            <thead>
              <tr className="border-b border-border/30 bg-muted/20">
                {['Code', 'Type', 'Party', 'Amount', 'Outstanding', 'Start', 'Due Date', 'Status', 'Actions'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-widest text-muted-foreground">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={9}><SkeletonRows rows={6} /></td></tr>
              ) : isError ? (
                <tr><td colSpan={9}><ErrorState onRetry={refetch} /></td></tr>
              ) : credits.length === 0 ? (
                <tr><td colSpan={9}><EmptyState message="No credit records found" /></td></tr>
              ) : (
                credits.map((c) => {
                  const overdue = isOverdue(c.due_date, c.status);
                  const outstanding = outstandingAmount(c);
                  return (
                    <tr key={c.uuid} className={cn('border-b border-border/20 hover:bg-muted/10 transition-colors', overdue && 'bg-rose-500/5')}>
                      <td className="px-4 py-3 font-mono text-xs font-bold">{c.credit_code}</td>
                      <td className="px-4 py-3 capitalize text-xs font-medium">{c.credit_type}</td>
                      <td className="px-4 py-3 text-xs">
                        {c.connected_party_type !== 'other' ? (
                          <button type="button" title="All credits and payments of this party"
                            onClick={() => setPartyOpen({ type: c.connected_party_type, uuid: c.connected_party_uuid, name: c.party_name })}
                            className="font-bold text-primary hover:underline text-left">
                            {c.party_name || 'Unknown'}
                          </button>
                        ) : (
                          <div className="font-medium">{c.party_name || '—'}</div>
                        )}
                        <div className="text-[10px] text-muted-foreground">
                          <span className="capitalize">{c.connected_party_type}</span>
                          {c.party_phone ? ` · ${c.party_phone}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-bold">{fmt(Number(c.amount))}</td>
                      <td className="px-4 py-3 text-xs font-black text-primary">{fmt(outstanding)}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{fmtDate(c.start_date)}</td>
                      <td className="px-4 py-3 text-xs">
                        <span className={cn(overdue && 'text-rose-600 font-bold')}>{fmtDate(c.due_date)}</span>
                        {overdue && <span className="ml-1 text-[9px] text-rose-600 font-black bg-rose-500/10 px-1 py-0.5 rounded">OVERDUE</span>}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={overdue && c.status !== 'settled' ? 'overdue' : c.status} />
                      </td>
                      <td className="px-4 py-3">
                        {c.status !== 'settled' && (
                          <button
                            onClick={() => setPayTarget(c)}
                            className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-[10px] font-black hover:bg-primary/20 transition-colors"
                          >
                            Pay
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} limit={PAGE_SIZE} total={data?.meta?.total ?? 0} onPage={setPage} />
      </div>

      {/* Create Credit Modal */}
      <Modal title="New Credit Record" open={createOpen} onClose={() => setCreateOpen(false)}>
        <Field label="Credit Type" required>
          <select className={selectCls} value={cf.credit_type} onChange={(e) => setCf({ ...cf, credit_type: e.target.value as 'payable' | 'receivable' })}>
            <option value="payable">Payable (we owe)</option>
            <option value="receivable">Receivable (owed to us)</option>
          </select>
        </Field>
        <Field label="Party Type" required>
          <select className={selectCls} value={cf.connected_party_type} onChange={(e) => setCf({ ...cf, connected_party_type: e.target.value as 'supplier' | 'customer' | 'other' })}>
            <option value="supplier">Supplier</option>
            <option value="customer">Customer</option>
            <option value="other">Other</option>
          </select>
        </Field>
        <Field label="Party UUID" required>
          <input type="text" className={inputCls} placeholder="UUID of the party" value={cf.connected_party_uuid ?? ''} onChange={(e) => setCf({ ...cf, connected_party_uuid: e.target.value })} />
        </Field>
        <Field label="Amount" required>
          <input type="number" min="0" step="0.01" className={inputCls} value={cf.amount ?? ''} onChange={(e) => setCf({ ...cf, amount: parseFloat(e.target.value) })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start Date" required>
            <input type="date" className={inputCls} value={cf.start_date ?? ''} onChange={(e) => setCf({ ...cf, start_date: e.target.value })} />
          </Field>
          <Field label="Due Date" required>
            <input type="date" className={inputCls} value={cf.due_date ?? ''} onChange={(e) => setCf({ ...cf, due_date: e.target.value })} />
          </Field>
        </div>
        <Button className="w-full gap-2 rounded-xl" onClick={handleCreate} disabled={createCredit.isPending}>
          {createCredit.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          Create Credit
        </Button>
      </Modal>

      {/* Pay Credit Modal */}
      <Modal title={`Record Payment — ${payTarget?.credit_code}`} open={!!payTarget} onClose={() => setPayTarget(null)}>
        {payTarget && (
          <>
            <div className="rounded-xl bg-muted/30 p-3 text-xs space-y-1.5">
              <div className="flex justify-between"><span className="text-muted-foreground">Total</span><span className="font-bold">{fmt(Number(payTarget.amount))}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Outstanding</span><span className="font-black text-primary">{fmt(outstandingAmount(payTarget))}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Due</span><span className={cn('font-bold', isOverdue(payTarget.due_date, payTarget.status) && 'text-rose-600')}>{fmtDate(payTarget.due_date)}</span></div>
            </div>
            <Field label="Payment Amount" required>
              <input type="number" min="0.01" step="0.01" className={inputCls} value={pf.amount ?? ''} onChange={(e) => setPf({ ...pf, amount: parseFloat(e.target.value) })} />
            </Field>
            <Field label="Ledger Type" required>
              <select className={selectCls} value={pf.ledger_type} onChange={(e) => setPf({ ...pf, ledger_type: e.target.value as 'bank' | 'cash', bank_uuid: undefined })}>
                <option value="cash">Cash</option>
                <option value="bank">Bank</option>
              </select>
            </Field>
            {pf.ledger_type === 'bank' && (
              <Field label="Bank Account" required>
                <select className={selectCls} value={pf.bank_uuid ?? ''} onChange={(e) => setPf({ ...pf, bank_uuid: e.target.value })}>
                  <option value="">Select bank…</option>
                  {banks.filter(b => b.is_active).map((b) => (
                    <option key={b.uuid} value={b.uuid}>{b.bank_name} — {b.account_number}</option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Remarks">
              <input type="text" className={inputCls} placeholder="Optional note" value={pf.remarks ?? ''} onChange={(e) => setPf({ ...pf, remarks: e.target.value })} />
            </Field>
            <Button className="w-full gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handlePay} disabled={payCredit.isPending}>
              {payCredit.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Confirm Payment
            </Button>
          </>
        )}
      </Modal>
      {partyOpen && <PartyCredits party={partyOpen} onClose={() => setPartyOpen(null)} />}
    </PageContainer>
  );
}
