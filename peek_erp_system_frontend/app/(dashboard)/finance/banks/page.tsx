'use client';

import { useState } from 'react';
import { useCurrencySymbol } from '@/hooks/useCurrencySymbol';
import {
  Building2,
  Plus,
  Loader2,
  AlertTriangle,
  RefreshCcw,
  ReceiptText,
  ChevronDown,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageContainer } from '@/components/layout/PageContainer';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { cn } from '@/utils/cn';
import { useBanks, useBankTransactions, useCreateBank, useCreateBankTx } from '@/hooks/useFinance';
import { CreateBankPayload, CreateBankTxPayload, BankTransaction } from '@/types/finance.types';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (n: number) =>
  new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

const fmtDate = (d: string | null | undefined) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
};

// ─── Shared UI atoms ──────────────────────────────────────────────────────────

function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 rounded-xl bg-muted/30 animate-pulse" />
      ))}
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="py-12 flex flex-col items-center gap-3 text-muted-foreground">
      <ReceiptText className="w-8 h-8 opacity-20" />
      <p className="text-sm font-medium">{message}</p>
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="py-12 flex flex-col items-center gap-3 text-muted-foreground">
      <AlertTriangle className="w-8 h-8 text-destructive/40" />
      <p className="text-sm font-medium">Failed to load data</p>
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

// ─── Bank transactions sub-panel ──────────────────────────────────────────────

function BankTransactionsPanel({ bankUuid }: { bankUuid: string }) {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useBankTransactions({ bank_uuid: bankUuid, page, limit: 15 });
  const txs: BankTransaction[] = data?.transactions ?? [];

  if (isLoading) return <SkeletonRows rows={3} />;
  if (txs.length === 0) return <EmptyState message="No transactions yet" />;

  return (
    <>
    <table className="w-full text-sm">
      <thead>
        <tr className="bg-muted/10">
          {['Code', 'Date', 'Type', 'Reference', 'Reason', 'Amount'].map((h) => (
            <th key={h} className="px-4 py-2 text-left text-[10px] font-black uppercase tracking-widest text-muted-foreground">{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {txs.map((t) => (
          <tr key={t.uuid} className="border-t border-border/10 hover:bg-muted/5 transition-colors">
            <td className="px-4 py-2 font-mono text-xs font-bold">{t.transaction_code}</td>
            <td className="px-4 py-2 text-xs text-muted-foreground">{fmtDate(t.created_at ?? t.createdAt)}</td>
            <td className="px-4 py-2">
              <span className={cn('text-[10px] font-black px-1.5 py-0.5 rounded-full border',
                t.transaction_type === 'credit'
                  ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                  : 'bg-rose-500/10 text-rose-600 border-rose-500/20',
              )}>
                {t.transaction_type === 'credit' ? 'Credit' : 'Debit'}
              </span>
            </td>
            <td className="px-4 py-2 text-xs text-muted-foreground">{t.reference_type ?? '—'}</td>
            <td className="px-4 py-2 text-xs truncate max-w-[160px]">{t.reason ?? '—'}</td>
            <td className={cn('px-4 py-2 text-xs font-black', t.transaction_type === 'credit' ? 'text-emerald-600' : 'text-rose-600')}>
              {t.transaction_type === 'credit' ? '+' : '-'}{fmt(Number(t.amount))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    <Pagination page={page} limit={15} total={data?.meta?.total ?? 0} onPage={setPage} />
    </>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function BanksPage() {
  const currency = useCurrencySymbol();
  const [createBankOpen, setCreateBankOpen] = useState(false);
  const [txModalBank, setTxModalBank] = useState<string | null>(null);
  const [expandedBank, setExpandedBank] = useState<string | null>(null);

  const { data: bankData, isLoading, isError, refetch } = useBanks();
  const banks = bankData?.banks ?? [];

  const createBank = useCreateBank();
  const createTx = useCreateBankTx();

  const [bf, setBf] = useState<Partial<CreateBankPayload>>({
    account_type: 'current',
    opening_balance: 0,
    is_cheque_enabled: false,
    is_card_enabled: false,
  });
  const [tf, setTf] = useState<Partial<CreateBankTxPayload>>({ transaction_type: 'credit' });

  const handleCreateBank = async () => {
    if (!bf.account_number || !bf.account_holder_name || !bf.bank_name) return;
    await createBank.mutateAsync(bf as CreateBankPayload);
    setCreateBankOpen(false);
    setBf({ account_type: 'current', opening_balance: 0, is_cheque_enabled: false, is_card_enabled: false });
  };

  const handleCreateTx = async () => {
    if (!tf.bank_uuid || !tf.amount || !tf.transaction_type) return;
    await createTx.mutateAsync(tf as CreateBankTxPayload);
    setTxModalBank(null);
    setTf({ transaction_type: 'credit' });
  };

  const totalBalance = banks.filter(b => b.is_active).reduce((s, b) => s + Number(b.current_balance), 0);

  return (
    <PageContainer>
      <PageHeader
        title="Bank Accounts"
        description="View bank accounts, record transactions, and track balances across all accounts."
        actions={
          <Button onClick={() => setCreateBankOpen(true)} className="gap-2 rounded-xl">
            <Plus className="w-4 h-4" /> Add Bank Account
          </Button>
        }
      />

      {/* Total balance */}
      {!isLoading && banks.length > 0 && (
        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5 flex items-center gap-4 mb-6">
          <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
            <Building2 className="w-6 h-6 text-primary" />
          </div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Combined Bank Balance</p>
            <p className="text-2xl font-black text-primary">{fmt(totalBalance)}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">{banks.filter(b => b.is_active).length} active account{banks.filter(b => b.is_active).length !== 1 ? 's' : ''}</p>
          </div>
        </div>
      )}

      {/* Bank list */}
      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-muted/30 animate-pulse" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : banks.length === 0 ? (
        <div className="py-20 flex flex-col items-center gap-4 text-muted-foreground">
          <Building2 className="w-14 h-14 opacity-15" />
          <div className="text-center">
            <p className="font-bold text-sm">No bank accounts yet</p>
            <p className="text-xs mt-1">Add your first bank account to get started.</p>
          </div>
          <Button onClick={() => setCreateBankOpen(true)} className="gap-2 rounded-xl mt-2">
            <Plus className="w-4 h-4" /> Add Bank Account
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {banks.map((bank) => (
            <div key={bank.uuid} className="rounded-2xl border border-border/40 bg-card overflow-hidden">
              {/* Bank header row */}
              <div className="p-5 flex items-center gap-4">
                <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/20 flex-shrink-0">
                  <Building2 className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-black text-sm">{bank.bank_name}</p>
                    <span className={cn('text-[9px] font-black px-1.5 py-0.5 rounded border',
                      bank.is_active
                        ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                        : 'bg-muted/50 text-muted-foreground border-border/40',
                    )}>
                      {bank.is_active ? 'Active' : 'Inactive'}
                    </span>
                    {bank.is_cheque_enabled && (
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded border bg-blue-500/10 text-blue-600 border-blue-500/20">Cheque</span>
                    )}
                    {bank.is_card_enabled && (
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded border bg-violet-500/10 text-violet-600 border-violet-500/20">Card</span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {bank.account_holder_name} · ···{bank.account_number.slice(-4)} · <span className="capitalize">{bank.account_type}</span>
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold mb-0.5">Balance</p>
                  <p className="text-lg font-black text-primary">{fmt(Number(bank.current_balance))}</p>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    onClick={() => {
                      setTxModalBank(bank.uuid);
                      setTf({ transaction_type: 'credit', bank_uuid: bank.uuid });
                    }}
                    className="px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-[10px] font-black hover:bg-primary/20 transition-colors whitespace-nowrap"
                  >
                    Record Tx
                  </button>
                  <button
                    onClick={() => setExpandedBank(expandedBank === bank.uuid ? null : bank.uuid)}
                    className="w-8 h-8 rounded-lg bg-muted/40 flex items-center justify-center hover:bg-muted/70 transition-colors"
                  >
                    <ChevronDown className={cn('w-4 h-4 transition-transform', expandedBank === bank.uuid && 'rotate-180')} />
                  </button>
                </div>
              </div>

              {/* Expanded transaction history */}
              {expandedBank === bank.uuid && (
                <div className="border-t border-border/30 overflow-x-auto">
                  <BankTransactionsPanel bankUuid={bank.uuid} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create Bank Modal */}
      <Modal title="Add Bank Account" open={createBankOpen} onClose={() => setCreateBankOpen(false)}>
        <Field label="Account Type" required>
          <select className={selectCls} value={bf.account_type} onChange={(e) => setBf({ ...bf, account_type: e.target.value as CreateBankPayload['account_type'] })}>
            <option value="savings">Savings</option>
            <option value="current">Current</option>
            <option value="corporate">Corporate</option>
            <option value="other">Other</option>
          </select>
        </Field>
        <Field label="Bank Name" required>
          <input type="text" className={inputCls} placeholder="e.g. Hatton National Bank" value={bf.bank_name ?? ''} onChange={(e) => setBf({ ...bf, bank_name: e.target.value })} />
        </Field>
        <Field label="Account Holder Name" required>
          <input type="text" className={inputCls} placeholder="Full name on account" value={bf.account_holder_name ?? ''} onChange={(e) => setBf({ ...bf, account_holder_name: e.target.value })} />
        </Field>
        <Field label="Account Number" required>
          <input type="text" className={inputCls} placeholder="Account number" value={bf.account_number ?? ''} onChange={(e) => setBf({ ...bf, account_number: e.target.value })} />
        </Field>
        <Field label="Opening Balance">
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-bold select-none">{currency}</span>
            <input
              type="number"
              min="0"
              step="0.01"
              className={`${inputCls} pl-7`}
              placeholder="0.00"
              value={bf.opening_balance ?? 0}
              onChange={(e) => setBf({ ...bf, opening_balance: parseFloat(e.target.value) || 0 })}
            />
          </div>
          <p className="text-[10px] text-muted-foreground mt-1">Current balance in this account. An opening transaction will be recorded automatically.</p>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Branch Name">
            <input type="text" className={inputCls} placeholder="Optional" value={bf.branch_name ?? ''} onChange={(e) => setBf({ ...bf, branch_name: e.target.value })} />
          </Field>
          <Field label="Branch Code">
            <input type="text" className={inputCls} placeholder="Optional" value={bf.branch_code ?? ''} onChange={(e) => setBf({ ...bf, branch_code: e.target.value })} />
          </Field>
        </div>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={bf.is_cheque_enabled ?? false} onChange={(e) => setBf({ ...bf, is_cheque_enabled: e.target.checked })} />
            Cheque Enabled
          </label>
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={bf.is_card_enabled ?? false} onChange={(e) => setBf({ ...bf, is_card_enabled: e.target.checked })} />
            Card Enabled
          </label>
        </div>
        <Button className="w-full gap-2 rounded-xl" onClick={handleCreateBank} disabled={createBank.isPending}>
          {createBank.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          Add Bank Account
        </Button>
      </Modal>

      {/* Record Bank Transaction Modal */}
      <Modal
        title="Record Bank Transaction"
        open={!!txModalBank}
        onClose={() => { setTxModalBank(null); setTf({ transaction_type: 'credit' }); }}
      >
        <Field label="Bank Account" required>
          <select className={selectCls} value={tf.bank_uuid ?? ''} onChange={(e) => setTf({ ...tf, bank_uuid: e.target.value })}>
            <option value="">Select bank…</option>
            {banks.filter(b => b.is_active).map((b) => (
              <option key={b.uuid} value={b.uuid}>{b.bank_name} — {b.account_number}</option>
            ))}
          </select>
        </Field>
        <Field label="Transaction Type" required>
          <select className={selectCls} value={tf.transaction_type} onChange={(e) => setTf({ ...tf, transaction_type: e.target.value as 'credit' | 'debit' })}>
            <option value="credit">Credit (Money In)</option>
            <option value="debit">Debit (Money Out)</option>
          </select>
        </Field>
        <Field label="Amount" required>
          <input type="number" min="0.01" step="0.01" className={inputCls} value={tf.amount ?? ''} onChange={(e) => setTf({ ...tf, amount: parseFloat(e.target.value) })} />
        </Field>
        <Field label="Reason">
          <input type="text" className={inputCls} placeholder="Optional description" value={tf.reason ?? ''} onChange={(e) => setTf({ ...tf, reason: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ref. Type">
            <input type="text" className={inputCls} placeholder="e.g. purchase" value={tf.reference_type ?? ''} onChange={(e) => setTf({ ...tf, reference_type: e.target.value })} />
          </Field>
        </div>
        <Button className="w-full gap-2 rounded-xl" onClick={handleCreateTx} disabled={createTx.isPending}>
          {createTx.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          Record Transaction
        </Button>
      </Modal>
    </PageContainer>
  );
}
