'use client';

import { useState } from 'react';
import {
  FileCheck,
  Plus,
  Loader2,
  AlertTriangle,
  RefreshCcw,
  CheckCircle2,
  XCircle,
  ReceiptText,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageContainer } from '@/components/layout/PageContainer';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { cn } from '@/utils/cn';
import { useCheques, useBanks, useCreateCheque, useUpdateChequeStatus } from '@/hooks/useFinance';
import { CreateChequePayload } from '@/types/finance.types';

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
      <p className="text-sm font-medium">Failed to load cheques</p>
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
  issued:    { label: 'Issued',    cls: 'bg-blue-500/10 text-blue-600 border-blue-500/20' },
  cleared:   { label: 'Cleared',   cls: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' },
  bounced:   { label: 'Bounced',   cls: 'bg-destructive/10 text-destructive border-destructive/20' },
  cancelled: { label: 'Cancelled', cls: 'bg-muted/60 text-muted-foreground border-border/40' },
};

function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] ?? { label: status, cls: 'bg-muted/40 text-muted-foreground border-border/30' };
  return <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-black border', cfg.cls)}>{cfg.label}</span>;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

const PAGE_SIZE = 20;

export default function ChequesPage() {
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [bankFilter, setBankFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const params = {
    page,
    limit: PAGE_SIZE,
    ...(statusFilter && { status: statusFilter }),
    ...(bankFilter && { bank_uuid: bankFilter }),
  };

  const { data, isLoading, isError, refetch } = useCheques(params);
  const { data: bankData } = useBanks();
  const banks = bankData?.banks ?? [];
  const cheques = data?.cheques ?? [];

  const createCheque = useCreateCheque();
  const updateStatus = useUpdateChequeStatus();

  const [cf, setCf] = useState<Partial<CreateChequePayload>>({
    transaction_type: 'out',
    issued_date: new Date().toISOString().split('T')[0],
  });

  const handleCreate = async () => {
    if (!cf.cheque_no || !cf.bank_uuid || !cf.amount || !cf.issued_date) return;
    await createCheque.mutateAsync(cf as CreateChequePayload);
    setCreateOpen(false);
    setCf({ transaction_type: 'out', issued_date: new Date().toISOString().split('T')[0] });
  };

  const handleStatus = (uuid: string, status: 'cleared' | 'bounced' | 'cancelled') => {
    updateStatus.mutate({ uuid, status });
  };

  const issuedCount = data?.summary?.issued?.count ?? 0;
  const issuedAmount = data?.summary?.issued?.amount ?? 0;
  const clearedCount = data?.summary?.cleared?.count ?? 0;

  return (
    <PageContainer>
      <PageHeader
        title="Cheques"
        description="Manage issued cheques, track clearing status, and handle bounced or cancelled cheques."
        actions={
          <Button onClick={() => setCreateOpen(true)} className="gap-2 rounded-xl">
            <Plus className="w-4 h-4" /> Issue Cheque
          </Button>
        }
      />

      {/* Summary bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="rounded-2xl border border-border/40 bg-card p-4 flex items-center gap-3">
          <FileCheck className="w-8 h-8 text-blue-600 bg-blue-500/10 rounded-xl p-1.5 flex-shrink-0" />
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Issued (Pending)</p>
            <p className="text-lg font-black">{issuedCount} <span className="text-sm font-bold text-muted-foreground">— {fmt(issuedAmount)}</span></p>
          </div>
        </div>
        <div className="rounded-2xl border border-border/40 bg-card p-4 flex items-center gap-3">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 bg-emerald-500/10 rounded-xl p-1.5 flex-shrink-0" />
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Cleared</p>
            <p className="text-lg font-black text-emerald-600">{clearedCount}</p>
          </div>
        </div>
        <div className="rounded-2xl border border-border/40 bg-card p-4 flex items-center gap-3">
          <XCircle className="w-8 h-8 text-destructive bg-destructive/10 rounded-xl p-1.5 flex-shrink-0" />
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Bounced</p>
            <p className="text-lg font-black text-destructive">{data?.summary?.bounced?.count ?? 0}</p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <select className={cn(selectCls, 'w-36')} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
          <option value="">All Status</option>
          <option value="issued">Issued</option>
          <option value="cleared">Cleared</option>
          <option value="bounced">Bounced</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select className={cn(selectCls, 'w-44')} value={bankFilter} onChange={(e) => { setBankFilter(e.target.value); setPage(1); }}>
          <option value="">All Banks</option>
          {banks.map((b) => (
            <option key={b.uuid} value={b.uuid}>{b.bank_name}</option>
          ))}
        </select>
        {(statusFilter || bankFilter) && (
          <Button variant="outline" size="sm" onClick={() => { setStatusFilter(''); setBankFilter(''); }} className="gap-1.5 rounded-xl">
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
                {['Cheque No', 'Bank', 'Issued', 'Due', 'Amount', 'Type', 'Status', 'Actions'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-widest text-muted-foreground">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={8}><SkeletonRows rows={5} /></td></tr>
              ) : isError ? (
                <tr><td colSpan={8}><ErrorState onRetry={refetch} /></td></tr>
              ) : cheques.length === 0 ? (
                <tr><td colSpan={8}><EmptyState message="No cheques found" /></td></tr>
              ) : (
                cheques.map((ch) => (
                  <tr key={ch.uuid} className="border-b border-border/20 hover:bg-muted/10 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs font-bold">{ch.cheque_no}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-bold">{ch.bank?.bank_name ?? '—'}</span>
                      {ch.bank?.account_number && (
                        <span className="text-muted-foreground ml-1">···{ch.bank.account_number.slice(-4)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">{fmtDate(ch.issued_date)}</td>
                    <td className="px-4 py-3 text-xs">{fmtDate(ch.due_date)}</td>
                    <td className="px-4 py-3 text-xs font-bold">{fmt(Number(ch.amount))}</td>
                    <td className="px-4 py-3">
                      <span className={cn('text-[10px] font-black px-2 py-0.5 rounded-full border',
                        ch.transaction_type === 'out'
                          ? 'bg-rose-500/10 text-rose-600 border-rose-500/20'
                          : 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
                      )}>
                        {ch.transaction_type === 'out' ? 'Out' : 'In'}
                      </span>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={ch.status} /></td>
                    <td className="px-4 py-3">
                      {ch.status === 'issued' && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleStatus(ch.uuid, 'cleared')}
                            disabled={updateStatus.isPending}
                            className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center hover:bg-emerald-500/20 transition-colors"
                            title="Mark Cleared"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleStatus(ch.uuid, 'bounced')}
                            disabled={updateStatus.isPending}
                            className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center hover:bg-amber-500/20 transition-colors"
                            title="Mark Bounced"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleStatus(ch.uuid, 'cancelled')}
                            disabled={updateStatus.isPending}
                            className="w-7 h-7 rounded-lg bg-muted/40 text-muted-foreground flex items-center justify-center hover:bg-muted/70 transition-colors"
                            title="Cancel"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} limit={PAGE_SIZE} total={data?.meta?.total ?? 0} onPage={setPage} />
      </div>

      {/* Create Cheque Modal */}
      <Modal title="Issue New Cheque" open={createOpen} onClose={() => setCreateOpen(false)}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Cheque No" required>
            <input type="text" className={inputCls} placeholder="e.g. 001234" value={cf.cheque_no ?? ''} onChange={(e) => setCf({ ...cf, cheque_no: e.target.value })} />
          </Field>
          <Field label="Type" required>
            <select className={selectCls} value={cf.transaction_type} onChange={(e) => setCf({ ...cf, transaction_type: e.target.value as 'in' | 'out' })}>
              <option value="out">Outgoing (Pay)</option>
              <option value="in">Incoming (Receive)</option>
            </select>
          </Field>
        </div>
        <Field label="Bank Account" required>
          <select className={selectCls} value={cf.bank_uuid ?? ''} onChange={(e) => setCf({ ...cf, bank_uuid: e.target.value })}>
            <option value="">Select bank…</option>
            {banks.filter(b => b.is_active && b.is_cheque_enabled).map((b) => (
              <option key={b.uuid} value={b.uuid}>{b.bank_name} — {b.account_number}</option>
            ))}
          </select>
        </Field>
        <Field label="Amount" required>
          <input type="number" min="0.01" step="0.01" className={inputCls} value={cf.amount ?? ''} onChange={(e) => setCf({ ...cf, amount: parseFloat(e.target.value) })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Issued Date" required>
            <input type="date" className={inputCls} value={cf.issued_date ?? ''} onChange={(e) => setCf({ ...cf, issued_date: e.target.value })} />
          </Field>
          <Field label="Due Date">
            <input type="date" className={inputCls} value={cf.due_date ?? ''} onChange={(e) => setCf({ ...cf, due_date: e.target.value })} />
          </Field>
        </div>
        <Field label="Reason">
          <input type="text" className={inputCls} placeholder="Optional" value={cf.reason ?? ''} onChange={(e) => setCf({ ...cf, reason: e.target.value })} />
        </Field>
        <Button className="w-full gap-2 rounded-xl" onClick={handleCreate} disabled={createCheque.isPending}>
          {createCheque.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          Issue Cheque
        </Button>
      </Modal>
    </PageContainer>
  );
}
