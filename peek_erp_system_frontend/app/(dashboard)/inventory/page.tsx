'use client';

import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useState, useMemo, useCallback, useRef } from 'react';
import { useCurrencySymbol } from '@/hooks/useCurrencySymbol';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Package, AlertTriangle, TrendingDown, TrendingUp, Boxes, History,
  ClipboardList, RefreshCw, Plus, X, Loader2, Search, ChevronLeft,
  ChevronRight, CheckCircle2, XCircle, Clock, ArrowDownCircle, ArrowUpCircle,
  ReceiptText, Trash2, ArrowRight, Truck, Flame, Wrench,
  RotateCcw, MessageCircleQuestion, ScanSearch, PackagePlus, Building2, UserCheck,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageContainer } from '@/components/layout/PageContainer';
import { Button } from '@/components/ui/Button';
import { useBusinessStore } from '@/store/business.store';
import {
  useCurrentStock, useStockMovements, useStockAdjustments,
  useCreateAdjustment, useApproveAdjustment, useRejectAdjustment,
  useSearchStock,
} from '@/hooks/useInventory';
import { StockPlan } from '@/components/ai/StockPlan';
import { useAiStatus } from '@/hooks/useAi';
import { usePermission } from '@/hooks/usePermission';
import { useAiStore } from '@/store/ai.store';
import { supplierService } from '@/services/supplier.service';
import { expiryService, ExpiryAction, ExpiryBatch, ExpiryStatus } from '@/services/expiry.service';
import apiClient from '@/services/apiClient';
import { API_ROUTES } from '@/constants/routes';
import {
  CurrentStockItem, StockMovement, StockAdjustment,
  CreateAdjustmentItemPayload, AdjustmentType,
} from '@/types/inventory.types';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (n: number | string | undefined | null, decimals = 2) =>
  new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(Number(n) || 0);

const fmtDate = (d?: string | null) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
};

const fmtDateTime = (d?: string | null) => {
  if (!d) return '—';
  return new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
};

type Tab = 'stock' | 'expiry' | 'movements' | 'adjustments';

// ─── Shared atoms ─────────────────────────────────────────────────────────────

function SkeletonRows({ rows = 6 }: { rows?: number }) {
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
      <ReceiptText className="w-10 h-10 opacity-15" />
      <p className="text-sm font-bold">{message}</p>
    </div>
  );
}

function Modal({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: React.ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl bg-card rounded-2xl border border-border/50 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/40 shrink-0">
          <h3 className="font-black text-sm">{title}</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-muted/40 flex items-center justify-center hover:bg-muted/70 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto flex-1 p-6">{children}</div>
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

function StatusBadge({ status }: { status: 'pending' | 'approved' | 'rejected' }) {
  const map = {
    pending: { cls: 'bg-amber-500/10 text-amber-600 border-amber-500/20', icon: Clock, label: 'Pending' },
    approved: { cls: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20', icon: CheckCircle2, label: 'Approved' },
    rejected: { cls: 'bg-rose-500/10 text-rose-600 border-rose-500/20', icon: XCircle, label: 'Rejected' },
  };
  const { cls, icon: Icon, label } = map[status];
  return (
    <span className={cn('inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full border', cls)}>
      <Icon className="w-3 h-3" /> {label}
    </span>
  );
}

function DirectionBadge({ dir, type }: { dir: 'in' | 'out'; type: string }) {
  const isIn = dir === 'in';
  return (
    <div className="flex flex-col gap-0.5">
      <span className={cn('inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full border w-fit',
        isIn ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' : 'bg-rose-500/10 text-rose-600 border-rose-500/20')}>
        {isIn ? <ArrowDownCircle className="w-3 h-3" /> : <ArrowUpCircle className="w-3 h-3" />}
        Stock {isIn ? 'IN' : 'OUT'}
      </span>
      <span className="text-[10px] text-muted-foreground capitalize">{type}</span>
    </div>
  );
}

function Pagination({ meta, page, onPage }: { meta: { total: number; total_pages: number }; page: number; onPage: (p: number) => void }) {
  if (meta.total_pages <= 1) return null;
  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-border/30 text-xs text-muted-foreground">
      <span>{meta.total} total records</span>
      <div className="flex items-center gap-1">
        <button onClick={() => onPage(page - 1)} disabled={page <= 1}
          className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-muted/60 disabled:opacity-30 transition-colors">
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <span className="px-2 font-bold">{page} / {meta.total_pages}</span>
        <button onClick={() => onPage(page + 1)} disabled={page >= meta.total_pages}
          className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-muted/60 disabled:opacity-30 transition-colors">
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

// ─── Stock Levels Tab ─────────────────────────────────────────────────────────

function StockTab({ businessId, branchId }: { businessId: string; branchId?: string }) {
  const currency = useCurrencySymbol();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const searchTerm = useDebouncedValue(search.trim());
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const { data, isLoading, isError, refetch } = useCurrentStock({
    page, limit: 20,
    branch_id: branchId || undefined,
    low_stock: lowStockOnly || undefined,
    search: searchTerm || undefined,
  });

  const { hasPermission } = usePermission();
  const { data: ai } = useAiStatus(hasPermission('BACKEND:AI:ASSISTANT:CREATE'));
  const askAbout = (product: string) => {
    const assistant = useAiStore.getState();
    assistant.setBranch(branchId ?? null);
    assistant.setOpen(true);
    assistant.ask(`How is "${product}" selling, and will the stock last?`);
  };

  const stocks = data?.stocks ?? [];
  const meta = data?.meta ?? { total: 0, total_pages: 1 };

  const totalValue = data?.summary?.stock_value ?? 0;
  const lowCount = data?.summary?.low_stock ?? 0;

  return (
    <div className="space-y-4">
      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Batches', value: meta.total, icon: Boxes, color: 'text-primary', bg: 'bg-primary/10' },
          { label: 'Low Stock', value: lowCount, icon: AlertTriangle, color: 'text-amber-500', bg: 'bg-amber-500/10' },
          { label: 'Out of Stock', value: data?.summary?.out_of_stock ?? 0, icon: Package, color: 'text-blue-500', bg: 'bg-blue-500/10' },
          { label: 'Est. Value', value: `${currency}${fmt(totalValue, 0)}`, icon: TrendingUp, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
        ].map((c) => (
          <div key={c.label} className="rounded-2xl border border-border/40 bg-card p-4 flex items-center gap-3">
            <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center shrink-0', c.bg)}>
              <c.icon className={cn('w-5 h-5', c.color)} />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{c.label}</p>
              <p className={cn('text-xl font-black', c.color)}>{isLoading ? '…' : c.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <input className={cn(inputCls, 'pl-9')} placeholder="Search by name, SKU, barcode…"
            value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        </div>
        <label className="flex items-center gap-2 text-xs font-bold cursor-pointer whitespace-nowrap">
          <input type="checkbox" className="rounded" checked={lowStockOnly}
            onChange={(e) => { setLowStockOnly(e.target.checked); setPage(1); }} />
          Low stock only
        </label>
        <button onClick={() => refetch()} className="text-xs font-bold text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
        {branchId && (
          <span className="inline-flex items-center gap-1.5 text-[10px] font-black px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 whitespace-nowrap">
            <Building2 className="w-3 h-3" /> Active branch only
          </span>
        )}
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-border/40 bg-card overflow-hidden">
        {isLoading ? <SkeletonRows /> : isError ? (
          <EmptyState message="Failed to load stock data" />
        ) : stocks.length === 0 ? (
          <EmptyState message="No stock records found" />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-muted/20 border-b border-border/30">
                    {['Product', 'Category', 'Available Qty', 'Buy Price', 'Sell Price', 'Expiry', 'Status'].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-widest text-muted-foreground whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {stocks.map((s) => {
                    const qty = Number(s.available_quantity);
                    const threshold = s.product?.low_stock_threshold ?? 10;
                    const isLow = qty <= threshold;
                    const isExpiringSoon = s.expiry_date && (() => {
                      const days = (new Date(s.expiry_date!).getTime() - Date.now()) / 86400000;
                      return days >= 0 && days <= (s.product?.is_expiry_enabled ? 30 : 0);
                    })();
                    return (
                      <tr key={s.uuid} className="border-t border-border/10 hover:bg-muted/5 transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div>
                              <p className="font-bold text-sm leading-tight">{s.product?.name ?? '—'}</p>
                              <p className="text-[10px] font-mono text-muted-foreground">{s.product?.product_code} {s.product?.sku ? `· ${s.product.sku}` : ''}</p>
                            </div>
                            {ai?.enabled && s.product?.name && (
                              <button
                                type="button"
                                onClick={() => askAbout(s.product!.name)}
                                aria-label={`Ask the assistant about ${s.product.name}`}
                                title="Ask the assistant about this product"
                                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted/50 hover:text-primary"
                              >
                                <MessageCircleQuestion className="h-4 w-4" aria-hidden />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-xs bg-muted/40 px-2 py-0.5 rounded-lg border border-border/30 text-muted-foreground">
                            {s.product?.category?.name ?? '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className={cn('font-black text-sm', isLow ? 'text-amber-500' : 'text-foreground')}>
                              {fmt(qty, 2)}
                            </span>
                            <span className="text-[10px] text-muted-foreground">{s.product?.unit}</span>
                            {isLow && <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs font-bold">{currency}{fmt(s.purchase_price)}</td>
                        <td className="px-4 py-3 text-xs font-black text-emerald-600">{currency}{fmt(s.selling_price)}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {s.product?.is_expiry_enabled ? (
                            <span className={cn(isExpiringSoon ? 'text-rose-500 font-bold' : '')}>
                              {fmtDate(s.expiry_date)}
                            </span>
                          ) : '—'}
                        </td>
                        <td className="px-4 py-3">
                          {isLow ? (
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 border border-amber-500/20">
                              Low Stock
                            </span>
                          ) : (
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                              OK
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination meta={meta} page={page} onPage={setPage} />
          </>
        )}
      </div>
    </div>
  );
}

// ─── Movements Tab ────────────────────────────────────────────────────────────

function MovementsTab() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [dirFilter, setDirFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const { data, isLoading, isError } = useStockMovements({ page, limit: 20 });
  const movements: StockMovement[] = data?.movements ?? [];
  const meta = data?.meta ?? { total: 0, total_pages: 1 };

  const filtered = useMemo(() => {
    return movements.filter((m) => {
      const matchSearch = !search.trim() ||
        m.product?.name?.toLowerCase().includes(search.toLowerCase()) ||
        m.movement_code?.toLowerCase().includes(search.toLowerCase());
      const matchDir = !dirFilter || m.movement_direction === dirFilter;
      const matchType = !typeFilter || m.movement_type === typeFilter;
      return matchSearch && matchDir && matchType;
    });
  }, [movements, search, dirFilter, typeFilter]);

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <input className={cn(inputCls, 'pl-9')} placeholder="Search product or movement code…"
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className={cn(selectCls, 'w-auto')} value={dirFilter} onChange={(e) => setDirFilter(e.target.value)}>
          <option value="">All Directions</option>
          <option value="in">Stock IN</option>
          <option value="out">Stock OUT</option>
        </select>
        <select className={cn(selectCls, 'w-auto')} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="">All Types</option>
          <option value="purchase">Purchase</option>
          <option value="sale">Sale</option>
          <option value="adjustment">Adjustment</option>
          <option value="transfer">Transfer</option>
        </select>
      </div>

      <div className="rounded-2xl border border-border/40 bg-card overflow-hidden">
        {isLoading ? <SkeletonRows /> : isError ? (
          <EmptyState message="Failed to load movements" />
        ) : filtered.length === 0 ? (
          <EmptyState message="No stock movements found" />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-muted/20 border-b border-border/30">
                    {['Code', 'Product', 'Direction / Type', 'Quantity', 'Reference', 'Remarks', 'Date'].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-widest text-muted-foreground whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((m) => (
                    <tr key={m.uuid} className="border-t border-border/10 hover:bg-muted/5 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-primary">{m.movement_code}</td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-sm leading-tight">{m.product?.name ?? '—'}</p>
                        {m.product?.sku && <p className="text-[10px] text-muted-foreground">{m.product.sku}</p>}
                      </td>
                      <td className="px-4 py-3">
                        <DirectionBadge dir={m.movement_direction} type={m.movement_type} />
                      </td>
                      <td className="px-4 py-3 font-black text-sm">{fmt(m.quantity, 2)}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {m.reference_type ? (
                          <span className="capitalize">{m.reference_type.replace('_', ' ')}</span>
                        ) : '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground max-w-[160px] truncate">{m.remarks ?? '—'}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">{fmtDateTime(m.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={meta} page={page} onPage={setPage} />
          </>
        )}
      </div>
    </div>
  );
}

// ─── Adjustments Tab ──────────────────────────────────────────────────────────

function AdjustmentsTab({ activeBranchId }: { activeBranchId?: string }) {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [detailAdj, setDetailAdj] = useState<StockAdjustment | null>(null);

  const { data, isLoading, isError } = useStockAdjustments({ page, limit: 20, status: statusFilter || undefined });
  const adjustments: StockAdjustment[] = data?.adjustments ?? [];
  const meta = data?.meta ?? { total: 0, total_pages: 1 };

  const approve = useApproveAdjustment();
  const reject = useRejectAdjustment();

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <select className={cn(selectCls, 'w-auto')} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
        <div className="flex-1" />
        <Button onClick={() => setCreateOpen(true)} className="gap-2 rounded-xl">
          <Plus className="w-4 h-4" /> New Adjustment
        </Button>
      </div>

      <div className="rounded-2xl border border-border/40 bg-card overflow-hidden">
        {isLoading ? <SkeletonRows /> : isError ? (
          <EmptyState message="Failed to load adjustments" />
        ) : adjustments.length === 0 ? (
          <EmptyState message="No adjustments found" />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-muted/20 border-b border-border/30">
                    {['Code', 'Type', 'Items', 'Reason', 'Status', 'Date', 'Actions'].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-widest text-muted-foreground whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {adjustments.map((adj) => (
                    <tr key={adj.uuid} className="border-t border-border/10 hover:bg-muted/5 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-primary">{adj.adjustment_code}</td>
                      <td className="px-4 py-3">
                        {adj.adjustment_type ? (() => {
                          const c = ADJ_TYPE_CONFIG[adj.adjustment_type];
                          return (
                            <span className={cn('inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full border', c.bg, c.color, c.border)}>
                              <c.icon className="w-3 h-3" />{c.label}
                            </span>
                          );
                        })() : <span className="text-[10px] text-muted-foreground">—</span>}
                      </td>
                      <td className="px-4 py-3">
                        <button onClick={() => setDetailAdj(adj)}
                          className="text-xs font-bold text-primary hover:underline underline-offset-2">
                          {adj.items?.length ?? 0} item{(adj.items?.length ?? 0) !== 1 ? 's' : ''}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground max-w-[160px] truncate">{adj.reason}</td>
                      <td className="px-4 py-3"><StatusBadge status={adj.status} /></td>
                      <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                        <div>{fmtDateTime(adj.createdAt)}</div>
                        {adj.total_loss_amount != null && Number(adj.total_loss_amount) > 0 && (
                          <div className="flex items-center gap-1 mt-0.5 text-rose-500 text-[10px] font-black">
                            <AlertTriangle className="w-3 h-3" />
                            Loss: ${fmt(adj.total_loss_amount)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {adj.status === 'pending' ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => approve.mutate(adj.uuid)}
                              disabled={approve.isPending}
                              className="text-[10px] font-black px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 hover:bg-emerald-500/20 transition-colors disabled:opacity-50"
                            >
                              {approve.isPending ? '…' : 'Approve'}
                            </button>
                            <button
                              onClick={() => reject.mutate(adj.uuid)}
                              disabled={reject.isPending}
                              className="text-[10px] font-black px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-600 border border-rose-500/20 hover:bg-rose-500/20 transition-colors disabled:opacity-50"
                            >
                              {reject.isPending ? '…' : 'Reject'}
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={meta} page={page} onPage={setPage} />
          </>
        )}
      </div>

      {createOpen && (
        <CreateAdjustmentModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          defaultBranchId={activeBranchId}
        />
      )}

      {detailAdj && (
        <AdjustmentDetailModal adj={detailAdj} onClose={() => setDetailAdj(null)} />
      )}
    </div>
  );
}

// ─── Adjustment Type Config ───────────────────────────────────────────────────

const ADJ_TYPE_CONFIG: Record<AdjustmentType, {
  label: string;
  description: string;
  icon: React.ElementType;
  color: string;
  bg: string;
  border: string;
  autoDirection: 'increase' | 'decrease' | 'both';
  defaultReason: string;
}> = {
  expired_disposal: {
    label: 'Expired Disposal',
    description: 'Remove stock that has passed its expiry date',
    icon: Flame,
    color: 'text-rose-500',
    bg: 'bg-rose-500/10',
    border: 'border-rose-500/30',
    autoDirection: 'decrease',
    defaultReason: 'Expired product disposal',
  },
  branch_transfer: {
    label: 'Branch Transfer',
    description: 'Move stock from this branch to another branch',
    icon: Truck,
    color: 'text-blue-500',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/30',
    autoDirection: 'decrease',
    defaultReason: 'Stock transfer to branch',
  },
  supplier_return: {
    label: 'Supplier Return',
    description: 'Return stock back to the original supplier',
    icon: RotateCcw,
    color: 'text-amber-500',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/30',
    autoDirection: 'decrease',
    defaultReason: 'Return to supplier',
  },
  damage_write_off: {
    label: 'Damage Write-off',
    description: 'Write off damaged, broken, or unusable stock',
    icon: Wrench,
    color: 'text-orange-500',
    bg: 'bg-orange-500/10',
    border: 'border-orange-500/30',
    autoDirection: 'decrease',
    defaultReason: 'Damaged goods write-off',
  },
  audit_correction: {
    label: 'Audit Correction',
    description: 'Fix discrepancies found during a physical stock count',
    icon: ScanSearch,
    color: 'text-violet-500',
    bg: 'bg-violet-500/10',
    border: 'border-violet-500/30',
    autoDirection: 'both',
    defaultReason: 'Physical audit correction',
  },
  stock_addition: {
    label: 'Stock Addition',
    description: 'Add unrecorded or found stock to inventory',
    icon: PackagePlus,
    color: 'text-emerald-500',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/30',
    autoDirection: 'increase',
    defaultReason: 'Unrecorded stock addition',
  },
};

// ─── Cart item type ────────────────────────────────────────────────────────────

type CartItem = {
  stock: CurrentStockItem;
  quantity: string;
  adjustment_type: 'increase' | 'decrease';
};

// ─── Step 1 – Type Selection ──────────────────────────────────────────────────

function StepType({ selected, onSelect }: { selected: AdjustmentType | null; onSelect: (t: AdjustmentType) => void }) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Select what kind of stock adjustment you are recording.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {(Object.entries(ADJ_TYPE_CONFIG) as [AdjustmentType, typeof ADJ_TYPE_CONFIG[AdjustmentType]][]).map(([key, cfg]) => {
          const isSelected = selected === key;
          return (
            <button
              key={key}
              onClick={() => onSelect(key)}
              className={cn(
                'text-left rounded-xl border p-3.5 transition-all duration-150 flex items-start gap-3',
                isSelected
                  ? `${cfg.bg} ${cfg.border} ring-1 ring-offset-0 shadow-sm`
                  : 'border-border/40 hover:border-border/70 hover:bg-muted/20',
              )}
            >
              <div className={cn('w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5', cfg.bg)}>
                <cfg.icon className={cn('w-4.5 h-4.5', cfg.color)} style={{ width: 18, height: 18 }} />
              </div>
              <div>
                <p className={cn('font-black text-sm', isSelected ? cfg.color : 'text-foreground')}>{cfg.label}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5 leading-tight">{cfg.description}</p>
              </div>
              {isSelected && <CheckCircle2 className={cn('w-4 h-4 ml-auto shrink-0 mt-0.5', cfg.color)} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Supplier Search Select ───────────────────────────────────────────────────

function SupplierSearchSelect({
  value, label: displayLabel, onChange,
}: {
  value: string;
  label: string;
  onChange: (uuid: string, name: string) => void;
}) {
  const [search, setSearch] = useState(displayLabel);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const { data: suppliers = [], isFetching } = useQuery({
    queryKey: ['suppliers', 'search', search],
    queryFn: () => supplierService.getSuppliers({ search, limit: 10 }),
    enabled: search.length >= 1,
    staleTime: 8000,
  });

  const handleSelect = (s: { uuid: string; name: string }) => {
    setSearch(s.name);
    setOpen(false);
    onChange(s.uuid, s.name);
  };

  return (
    <div className="relative" ref={ref}>
      <div className="relative">
        <UserCheck className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
        <input
          className={cn(inputCls, 'pl-9')}
          placeholder="Search supplier by name or phone…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setOpen(true); onChange('', e.target.value); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
        />
        {isFetching && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 animate-spin text-muted-foreground" />}
        {value && !isFetching && (
          <CheckCircle2 className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-emerald-500" />
        )}
      </div>
      {open && suppliers.length > 0 && (
        <div className="absolute top-full left-0 right-0 z-30 mt-1 bg-card border border-border/50 rounded-xl shadow-xl overflow-hidden max-h-48 overflow-y-auto">
          {suppliers.map((s) => (
            <button key={s.uuid} onMouseDown={() => handleSelect(s)}
              className={cn(
                'w-full text-left px-3 py-2.5 text-sm hover:bg-muted/50 transition-colors flex items-center gap-2',
                value === s.uuid && 'bg-primary/5',
              )}>
              <UserCheck className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="font-bold text-sm truncate">{s.name}</p>
                {s.phone && <p className="text-[10px] text-muted-foreground">{s.phone}</p>}
              </div>
              {value === s.uuid && <CheckCircle2 className="w-3.5 h-3.5 text-primary ml-auto shrink-0" />}
            </button>
          ))}
        </div>
      )}
      {value && (
        <p className="text-[10px] text-emerald-600 font-bold mt-1 flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3" /> Supplier selected
        </p>
      )}
    </div>
  );
}

// ─── Branch Search Select ─────────────────────────────────────────────────────

function BranchSearchSelect({
  value, onChange, excludeId,
}: {
  value: string;
  onChange: (uuid: string, name: string) => void;
  excludeId?: string;
}) {
  const [open, setOpen] = useState(false);

  const { data, isFetching } = useQuery({
    queryKey: ['branches', 'list'],
    queryFn: async () => {
      const res = await apiClient.get<any>(API_ROUTES.BUSINESS.BRANCHES);
      const d = res.data?.data;
      return Array.isArray(d) ? d : (d?.branches ?? []);
    },
    staleTime: 30000,
  });

  const branches = (data ?? []).filter((b: any) => b.uuid !== excludeId);
  const selected = branches.find((b: any) => b.uuid === value);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          inputCls,
          'w-full flex items-center gap-2 text-left cursor-pointer',
          !value && 'text-muted-foreground',
        )}
      >
        <Building2 className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        <span className="flex-1 text-sm">
          {selected ? (
            <span className="font-bold text-foreground">{selected.name ?? selected.branch_name}</span>
          ) : (
            'Select destination branch…'
          )}
        </span>
        {isFetching && <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" />}
        {value && !isFetching && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
      </button>

      {open && (
        <div className="absolute top-full left-0 right-0 z-30 mt-1 bg-card border border-border/50 rounded-xl shadow-xl overflow-hidden max-h-52 overflow-y-auto">
          {branches.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">No other branches found</p>
          ) : (
            branches.map((b: any) => (
              <button key={b.uuid} onMouseDown={() => { onChange(b.uuid, b.name ?? b.branch_name); setOpen(false); }}
                className={cn(
                  'w-full text-left px-3 py-2.5 text-sm hover:bg-muted/50 transition-colors flex items-center gap-2',
                  value === b.uuid && 'bg-primary/5',
                )}>
                <Building2 className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <div className="min-w-0">
                  <p className="font-bold truncate">{b.name ?? b.branch_name}</p>
                  {b.location && <p className="text-[10px] text-muted-foreground">{b.location}</p>}
                </div>
                {value === b.uuid && <CheckCircle2 className="w-3.5 h-3.5 text-primary ml-auto shrink-0" />}
              </button>
            ))
          )}
        </div>
      )}
      {value && (
        <p className="text-[10px] text-emerald-600 font-bold mt-1 flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3" /> Branch selected — stock moves out from current branch, in to selected branch on approval
        </p>
      )}
    </div>
  );
}

// ─── Step 2 – Details form ────────────────────────────────────────────────────

function StepDetails({
  adjType,
  reason, setReason,
  destBranchId, setDestBranchId, setDestBranchName,
  supplierUuid, setSupplierUuid, setSupplierName,
  currentBranchId,
}: {
  adjType: AdjustmentType;
  reason: string; setReason: (v: string) => void;
  destBranchId: string; setDestBranchId: (v: string) => void; setDestBranchName: (v: string) => void;
  supplierUuid: string; setSupplierUuid: (v: string) => void; setSupplierName: (v: string) => void;
  currentBranchId?: string;
}) {
  const cfg = ADJ_TYPE_CONFIG[adjType];

  return (
    <div className="space-y-4">
      {/* Context banner */}
      <div className={cn('flex items-center gap-3 rounded-xl border p-3', cfg.bg, cfg.border)}>
        <cfg.icon className={cn('w-5 h-5 shrink-0', cfg.color)} />
        <div>
          <p className={cn('text-sm font-black', cfg.color)}>{cfg.label}</p>
          <p className="text-[11px] text-muted-foreground">{cfg.description}</p>
        </div>
      </div>

      <Field label="Reason" required>
        <input type="text" className={inputCls} placeholder={cfg.defaultReason}
          value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>

      {adjType === 'branch_transfer' && (
        <Field label="Destination Branch" required>
          <BranchSearchSelect
            value={destBranchId}
            excludeId={currentBranchId}
            onChange={(uuid, name) => { setDestBranchId(uuid); setDestBranchName(name); }}
          />
        </Field>
      )}

      {adjType === 'supplier_return' && (
        <Field label="Supplier (optional)">
          <SupplierSearchSelect
            value={supplierUuid}
            label=""
            onChange={(uuid, name) => { setSupplierUuid(uuid); setSupplierName(name); }}
          />
        </Field>
      )}
    </div>
  );
}

// ─── Step 3 – Stock Search & Cart ─────────────────────────────────────────────

function StepStock({
  adjType, branchId, cart, onAdd, onRemove, onUpdateQty, onUpdateDir,
}: {
  adjType: AdjustmentType;
  branchId: string;
  cart: CartItem[];
  onAdd: (stock: CurrentStockItem) => void;
  onRemove: (stockUuid: string) => void;
  onUpdateQty: (stockUuid: string, qty: string) => void;
  onUpdateDir: (stockUuid: string, dir: 'increase' | 'decrease') => void;
}) {
  const currency = useCurrencySymbol();
  const [search, setSearch] = useState('');
  const cfg = ADJ_TYPE_CONFIG[adjType];
  const autoDir = cfg.autoDirection;

  const { data, isFetching } = useSearchStock(search, branchId || undefined);
  const results = data?.stocks ?? [];

  const inCart = useCallback((uuid: string) => cart.some((c) => c.stock.uuid === uuid), [cart]);

  const fmtDate = (d?: string | null) => {
    if (!d) return null;
    return new Date(d).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
  };

  return (
    <div className="space-y-4">
      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
        <input
          className={cn(inputCls, 'pl-9 pr-10')}
          placeholder="Search by product name, SKU, barcode…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {isFetching && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 animate-spin text-muted-foreground" />}
      </div>

      {/* Search Results */}
      {search.length >= 2 && (
        <div className="rounded-xl border border-border/40 bg-card overflow-hidden">
          {results.length === 0 && !isFetching ? (
            <p className="text-xs text-muted-foreground text-center py-6">No stock batches found for &ldquo;{search}&rdquo;</p>
          ) : (
            <div className="divide-y divide-border/20 max-h-52 overflow-y-auto">
              {results.map((s) => {
                const added = inCart(s.uuid);
                const isExpired = s.expiry_date && new Date(s.expiry_date) < new Date();
                return (
                  <div key={s.uuid} className={cn('flex items-center gap-3 px-3 py-2.5', added && 'opacity-50')}>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-bold text-sm truncate">{s.product?.name ?? '—'}</p>
                        {s.product?.sku && <span className="text-[10px] font-mono text-muted-foreground">{s.product.sku}</span>}
                      </div>
                      <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                        <span className="text-[10px] text-muted-foreground">Avail: <span className="font-black text-foreground">{fmt(s.available_quantity, 2)} {s.product?.unit}</span></span>
                        <span className="text-[10px] text-muted-foreground">Buy: <span className="font-black">{currency}{fmt(s.purchase_price)}</span></span>
                        {s.expiry_date && (
                          <span className={cn('text-[10px] font-bold', isExpired ? 'text-rose-500' : 'text-amber-500')}>
                            Exp: {fmtDate(s.expiry_date)}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => !added && onAdd(s)}
                      disabled={added}
                      className={cn(
                        'shrink-0 text-[10px] font-black px-3 py-1.5 rounded-lg border transition-colors',
                        added
                          ? 'bg-muted/30 text-muted-foreground border-border/30 cursor-not-allowed'
                          : `${cfg.bg} ${cfg.color} ${cfg.border} hover:opacity-80`,
                      )}
                    >
                      {added ? 'Added' : '+ Select'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Cart */}
      {cart.length > 0 && (
        <div className="space-y-2">
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
            Selected Stock ({cart.length} batch{cart.length !== 1 ? 'es' : ''})
          </p>
          {cart.map((c) => (
            <div key={c.stock.uuid} className="rounded-xl border border-border/40 bg-muted/10 p-3">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">{c.stock.product?.name}</p>
                  <p className="text-[10px] text-muted-foreground">
                    Buy ${fmt(c.stock.purchase_price)} · Available {fmt(c.stock.available_quantity, 2)}
                    {c.stock.expiry_date && ` · Exp ${fmtDate(c.stock.expiry_date)}`}
                  </p>
                </div>
                <button onClick={() => onRemove(c.stock.uuid)} className="text-muted-foreground hover:text-destructive transition-colors shrink-0 mt-0.5">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <input
                    type="number" min="0.001" step="0.001" className={cn(inputCls, 'h-8 text-xs')}
                    placeholder="Quantity"
                    value={c.quantity}
                    onChange={(e) => onUpdateQty(c.stock.uuid, e.target.value)}
                  />
                </div>
                {autoDir === 'both' ? (
                  <select
                    className={cn(selectCls, 'h-8 text-xs w-auto')}
                    value={c.adjustment_type}
                    onChange={(e) => onUpdateDir(c.stock.uuid, e.target.value as 'increase' | 'decrease')}
                  >
                    <option value="increase">Increase (+)</option>
                    <option value="decrease">Decrease (-)</option>
                  </select>
                ) : (
                  <span className={cn(
                    'text-[10px] font-black px-2.5 py-1 rounded-lg border',
                    autoDir === 'increase'
                      ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                      : 'bg-rose-500/10 text-rose-600 border-rose-500/20',
                  )}>
                    {autoDir === 'increase' ? '▲ Increase' : '▼ Decrease'}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {cart.length === 0 && search.length < 2 && (
        <div className="py-8 flex flex-col items-center gap-2 text-muted-foreground">
          <ScanSearch className="w-8 h-8 opacity-20" />
          <p className="text-xs font-bold">Search for stock batches to add</p>
          <p className="text-[11px]">Type at least 2 characters to search</p>
        </div>
      )}
    </div>
  );
}

// ─── Create Adjustment Modal (3-step wizard) ──────────────────────────────────

function CreateAdjustmentModal({ open, onClose, defaultBranchId }: {
  open: boolean; onClose: () => void; defaultBranchId?: string;
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [adjType, setAdjType] = useState<AdjustmentType | null>(null);
  const [reason, setReason] = useState('');
  const [destBranchId, setDestBranchId] = useState('');
  const [destBranchName, setDestBranchName] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [supplierUuid, setSupplierUuid] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);

  const branchId = defaultBranchId ?? '';
  const createAdj = useCreateAdjustment();

  // Reset on close
  const handleClose = () => {
    setStep(1); setAdjType(null); setReason(''); setDestBranchId(''); setDestBranchName('');
    setSupplierName(''); setSupplierUuid(''); setCart([]);
    onClose();
  };

  const handleSelectType = (t: AdjustmentType) => {
    setAdjType(t);
    setReason(ADJ_TYPE_CONFIG[t].defaultReason);
  };

  const handleAddToCart = useCallback((stock: CurrentStockItem) => {
    const cfg = adjType ? ADJ_TYPE_CONFIG[adjType] : null;
    const dir: 'increase' | 'decrease' = cfg?.autoDirection === 'both' ? 'decrease' : (cfg?.autoDirection ?? 'decrease');
    setCart((prev) => [...prev, { stock, quantity: '', adjustment_type: dir }]);
  }, [adjType]);

  const handleRemoveFromCart = useCallback((uuid: string) => {
    setCart((prev) => prev.filter((c) => c.stock.uuid !== uuid));
  }, []);

  const handleUpdateQty = useCallback((uuid: string, qty: string) => {
    setCart((prev) => prev.map((c) => c.stock.uuid === uuid ? { ...c, quantity: qty } : c));
  }, []);

  const handleUpdateDir = useCallback((uuid: string, dir: 'increase' | 'decrease') => {
    setCart((prev) => prev.map((c) => c.stock.uuid === uuid ? { ...c, adjustment_type: dir } : c));
  }, []);

  const isUuid = (v: string) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

  const canNext = () => {
    if (step === 1) return adjType !== null;
    if (step === 2) {
      if (!reason.trim()) return false;
      if (adjType === 'branch_transfer' && !isUuid(destBranchId)) return false;
      return true;
    }
    return cart.length > 0 && cart.every((c) => c.quantity && parseFloat(c.quantity) > 0);
  };

  const handleSubmit = async () => {
    if (!adjType) return;
    if (!branchId) return toast.error('No active branch selected');

    const items: CreateAdjustmentItemPayload[] = cart.map((c) => ({
      product_uuid: c.stock.product_uuid,
      stock_uuid: c.stock.uuid,
      quantity: parseFloat(c.quantity),
      adjustment_type: c.adjustment_type,
      purchase_price: Number(c.stock.purchase_price),
    }));

    const hasSupplier = adjType === 'supplier_return' && isUuid(supplierUuid);
    await createAdj.mutateAsync({
      branch_id: branchId,
      adjustment_type: adjType,
      reason,
      destination_branch_id: adjType === 'branch_transfer' ? destBranchId : undefined,
      connected_party_type: hasSupplier ? 'supplier' : undefined,
      connected_party_uuid: hasSupplier ? supplierUuid : undefined,
      items,
    });

    handleClose();
  };

  const STEP_LABELS = ['Adjustment Type', 'Details', 'Select Stock'];
  const cfg = adjType ? ADJ_TYPE_CONFIG[adjType] : null;

  return (
    <Modal
      title="New Stock Adjustment"
      open={open}
      onClose={handleClose}
    >
      {/* Step indicator */}
      <div className="flex items-center gap-0 mb-5">
        {STEP_LABELS.map((label, i) => {
          const s = (i + 1) as 1 | 2 | 3;
          const isPast = step > s;
          const isCurrent = step === s;
          return (
            <div key={s} className="flex items-center flex-1 min-w-0">
              <div className="flex flex-col items-center gap-1 shrink-0">
                <div className={cn(
                  'w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-black border-2 transition-all',
                  isPast ? 'bg-primary border-primary text-primary-foreground'
                    : isCurrent ? 'bg-primary/10 border-primary text-primary'
                      : 'bg-muted/30 border-border/40 text-muted-foreground',
                )}>
                  {isPast ? <CheckCircle2 className="w-3.5 h-3.5" /> : s}
                </div>
                <span className={cn('text-[9px] font-black uppercase tracking-widest whitespace-nowrap',
                  isCurrent ? 'text-primary' : 'text-muted-foreground')}>{label}</span>
              </div>
              {i < 2 && <div className={cn('flex-1 h-0.5 mx-2 rounded-full', isPast ? 'bg-primary' : 'bg-border/40')} />}
            </div>
          );
        })}
      </div>

      {/* Step content */}
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.15 }}>
          {step === 1 && <StepType selected={adjType} onSelect={handleSelectType} />}
          {step === 2 && adjType && (
            <StepDetails
              adjType={adjType} reason={reason} setReason={setReason}
              destBranchId={destBranchId} setDestBranchId={setDestBranchId} setDestBranchName={setDestBranchName}
              supplierUuid={supplierUuid} setSupplierUuid={setSupplierUuid} setSupplierName={setSupplierName}
              currentBranchId={branchId}
            />
          )}
          {step === 3 && adjType && (
            <>
              {/* Context chips */}
              <div className="flex flex-wrap gap-2 mb-3">
                {destBranchName && (
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-black px-2 py-1 rounded-full bg-blue-500/10 text-blue-600 border border-blue-500/20">
                    <Building2 className="w-3 h-3" /> To: {destBranchName}
                  </span>
                )}
                {supplierName && isUuid(supplierUuid) && (
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-black px-2 py-1 rounded-full bg-amber-500/10 text-amber-600 border border-amber-500/20">
                    <UserCheck className="w-3 h-3" /> Supplier: {supplierName}
                  </span>
                )}
              </div>
              <StepStock
                adjType={adjType} branchId={branchId} cart={cart}
                onAdd={handleAddToCart} onRemove={handleRemoveFromCart}
                onUpdateQty={handleUpdateQty} onUpdateDir={handleUpdateDir}
              />
            </>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Footer navigation */}
      <div className={cn('flex items-center mt-5 pt-4 border-t border-border/30', step > 1 ? 'justify-between' : 'justify-end')}>
        {step > 1 && (
          <Button variant="outline" size="sm" className="gap-1.5 rounded-xl" onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}>
            <ChevronLeft className="w-3.5 h-3.5" /> Back
          </Button>
        )}
        {step < 3 ? (
          <Button size="sm" className="gap-1.5 rounded-xl" disabled={!canNext()} onClick={() => setStep((s) => (s + 1) as 2 | 3)}>
            Next <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        ) : (
          <Button className="gap-2 rounded-xl" disabled={!canNext() || createAdj.isPending} onClick={handleSubmit}>
            {createAdj.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClipboardList className="w-4 h-4" />}
            Submit for Approval
          </Button>
        )}
      </div>
    </Modal>
  );
}

// ─── Adjustment Detail Modal ──────────────────────────────────────────────────

function AdjustmentDetailModal({ adj, onClose }: { adj: StockAdjustment; onClose: () => void }) {
  const currency = useCurrencySymbol();
  const typeCfg = adj.adjustment_type ? ADJ_TYPE_CONFIG[adj.adjustment_type] : null;
  return (
    <Modal title={`Adjustment — ${adj.adjustment_code}`} open onClose={onClose}>
      <div className="space-y-4">
        {typeCfg && (
          <div className={cn('flex items-center gap-3 rounded-xl border p-3', typeCfg.bg, typeCfg.border)}>
            <typeCfg.icon className={cn('w-5 h-5 shrink-0', typeCfg.color)} />
            <p className={cn('text-sm font-black', typeCfg.color)}>{typeCfg.label}</p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div><p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-0.5">Status</p><StatusBadge status={adj.status} /></div>
          <div><p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-0.5">Date</p><p className="font-bold">{fmtDateTime(adj.createdAt)}</p></div>
          <div className="col-span-2"><p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-0.5">Reason</p><p className="text-sm">{adj.reason}</p></div>
          {adj.destination_branch_id && (
            <div className="col-span-2">
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-0.5">Destination Branch</p>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-1 rounded-lg bg-blue-500/10 text-blue-600 border border-blue-500/20">
                <Building2 className="w-3 h-3" />{adj.destination_branch_id}
              </span>
            </div>
          )}
          {adj.connected_party_uuid && adj.connected_party_type === 'supplier' && (
            <div className="col-span-2">
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-0.5">Linked Supplier</p>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-1 rounded-lg bg-amber-500/10 text-amber-600 border border-amber-500/20">
                <UserCheck className="w-3 h-3" />{adj.connected_party_uuid}
              </span>
            </div>
          )}
          {adj.approved_at && (
            <div className="col-span-2"><p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-0.5">Approved At</p><p className="font-bold">{fmtDateTime(adj.approved_at)}</p></div>
          )}
          {adj.total_loss_amount != null && Number(adj.total_loss_amount) > 0 && (
            <div className="col-span-2">
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Inventory Loss Value</p>
              <div className="flex items-center gap-2 rounded-xl bg-rose-500/10 border border-rose-500/20 px-3 py-2">
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                <div>
                  <p className="font-black text-rose-600 text-sm">{currency}{fmt(adj.total_loss_amount)}</p>
                  <p className="text-[10px] text-muted-foreground">Total cost of written-off stock</p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">Items ({adj.items?.length ?? 0})</p>
          <div className="space-y-2">
            {(adj.items ?? []).map((item) => (
              <div key={item.uuid} className="rounded-xl border border-border/40 bg-muted/10 p-3 flex items-center justify-between">
                <div>
                  <p className="font-bold text-sm">{item.product?.name ?? item.product_uuid}</p>
                  {item.product?.sku && <p className="text-[10px] text-muted-foreground">{item.product.sku}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span className={cn(
                    'text-[10px] font-black px-2 py-0.5 rounded-full border',
                    item.adjustment_type === 'increase'
                      ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                      : 'bg-rose-500/10 text-rose-600 border-rose-500/20',
                  )}>
                    {item.adjustment_type === 'increase' ? '+' : '-'}{fmt(item.quantity, 2)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ─── Expiry Tab ───────────────────────────────────────────────────────────────

const EXPIRY_FILTERS: { key: ExpiryStatus; label: string }[] = [
  { key: 'expired', label: 'Expired' },
  { key: 'soon', label: 'Expiring soon' },
  { key: 'open', label: 'All needing action' },
  { key: 'handled', label: 'Done' },
];

const EXPIRY_ACTIONS: Record<ExpiryAction, { label: string; icon: React.ElementType; tone: string; help: string }> = {
  dispose: { label: 'Dispose', icon: Trash2, tone: 'text-rose-600', help: 'The stock is written off. Its cost is recorded as a loss in today\'s profit.' },
  return: { label: 'Return to supplier', icon: Truck, tone: 'text-sky-600', help: 'The stock goes back to the supplier, who owes you its cost: as a credit to collect later, or as cash now.' },
  replace: { label: 'Supplier replaces', icon: RotateCcw, tone: 'text-emerald-600', help: 'The supplier takes the expired goods and gives the same quantity with a new expiry date. No money changes hands.' },
  handled: { label: 'Mark as handled', icon: CheckCircle2, tone: 'text-violet-600', help: 'The stock stays (for example sold at a discount). It stops alerting; say what was done.' },
  fix_date: { label: 'Fix expiry date', icon: Clock, tone: 'text-amber-600', help: 'The date was entered wrongly. The batch is judged again on the new date.' },
};

/** default date to collect a supplier's refund */
const inDays30 = () => new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

const DONE_LABEL: Record<string, string> = { disposed: 'Disposed', returned: 'Returned', replaced: 'Replaced', handled: 'Handled' };

const daysText = (d: number) => (d < 0 ? `${-d} day${d === -1 ? '' : 's'} ago` : d === 0 ? 'today' : `in ${d} day${d === 1 ? '' : 's'}`);

function ExpiryTab({ branchId }: { branchId?: string }) {
  const currency = useCurrencySymbol();
  const { hasPermission } = usePermission();
  const canAct = hasPermission('BACKEND:RETAIL:STOCK_MOVEMENT:CREATE');
  const [status, setStatus] = useState<ExpiryStatus>('expired');
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 300);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Record<string, ExpiryBatch>>({});
  const [action, setAction] = useState<ExpiryAction | null>(null);

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['expiry', status, debounced, page, branchId],
    queryFn: () => expiryService.list({ status, search: debounced || undefined, page, limit: 50, branch_id: branchId }),
  });
  const batches = data?.batches ?? [];
  const summary = data?.summary;
  const chosen = Object.values(selected);
  const open = status !== 'handled';

  const pick = (s: ExpiryStatus) => { setStatus(s); setPage(1); setSelected({}); };
  const toggle = (b: ExpiryBatch) => setSelected((prev) => {
    const next = { ...prev };
    if (next[b.uuid]) delete next[b.uuid]; else next[b.uuid] = b;
    return next;
  });
  const allOnPage = batches.length > 0 && batches.every((b) => selected[b.uuid]);
  const toggleAll = () => setSelected((prev) => {
    const next = { ...prev };
    for (const b of batches) { if (allOnPage) delete next[b.uuid]; else next[b.uuid] = b; }
    return next;
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { key: 'expired' as const, label: 'Expired, still in stock', count: summary?.expired_count, value: summary?.expired_value, cls: 'border-rose-500/30 bg-rose-500/5 text-rose-600', icon: Flame },
          { key: 'soon' as const, label: `Expiring within ${summary?.alert_days ?? 30} days`, count: summary?.soon_count, value: summary?.soon_value, cls: 'border-amber-500/30 bg-amber-500/5 text-amber-600', icon: AlertTriangle },
          { key: 'handled' as const, label: 'Done', count: summary?.handled_count, value: null, cls: 'border-emerald-500/30 bg-emerald-500/5 text-emerald-600', icon: CheckCircle2 },
        ].map((c) => (
          <button key={c.key} onClick={() => pick(c.key)}
            className={cn('text-left rounded-2xl border p-4 transition-all', c.cls, status === c.key ? 'ring-2 ring-offset-1 ring-current/30' : 'opacity-80 hover:opacity-100')}>
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest"><c.icon className="w-3.5 h-3.5" />{c.label}</div>
            <p className="text-2xl font-black mt-1 text-foreground">{c.count ?? '—'} <span className="text-xs font-bold text-muted-foreground">batches</span></p>
            {c.value !== null && <p className="text-xs text-muted-foreground">Cost {currency} {fmt(c.value)}</p>}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {EXPIRY_FILTERS.map((f) => (
          <button key={f.key} onClick={() => pick(f.key)}
            className={cn('px-3 h-8 rounded-lg text-xs font-bold border transition-colors', status === f.key ? 'bg-primary text-primary-foreground border-primary' : 'border-border/50 text-muted-foreground hover:text-foreground')}>
            {f.label}
          </button>
        ))}
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <input className={cn(inputCls, 'pl-9 h-8')} placeholder="Search product…" value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        </div>
        <button onClick={() => refetch()} className="w-8 h-8 rounded-lg border border-border/50 flex items-center justify-center text-muted-foreground hover:text-foreground">
          <RefreshCw className={cn('w-3.5 h-3.5', isRefetching && 'animate-spin')} />
        </button>
      </div>

      {open && canAct && chosen.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5">
          <span className="text-xs font-bold mr-2">
            {chosen.length} selected · cost {currency} {fmt(chosen.reduce((s, b) => s + Number(b.cost_value), 0))}
          </span>
          {(Object.keys(EXPIRY_ACTIONS) as ExpiryAction[]).map((a) => {
            const A = EXPIRY_ACTIONS[a];
            return (
              <Button key={a} size="sm" variant="outline" onClick={() => setAction(a)} className="h-8 text-xs">
                <A.icon className={cn('w-3.5 h-3.5', A.tone)} />{A.label}
              </Button>
            );
          })}
          <button onClick={() => setSelected({})} className="ml-auto text-xs text-muted-foreground hover:text-foreground">Clear</button>
        </div>
      )}

      <div className="rounded-2xl border border-border/40 bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[820px]">
            <thead>
              <tr className="border-b border-border/30 bg-muted/20">
                {open && canAct && (
                  <th className="px-4 py-3 w-8"><input type="checkbox" checked={allOnPage} onChange={toggleAll} aria-label="Select all on this page" /></th>
                )}
                {['Product', 'Quantity', 'Cost', 'Expiry', open ? 'Last supplier' : 'Done', open && canAct ? 'Action' : ''].filter(Boolean).map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-widest text-muted-foreground">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={7}><SkeletonRows rows={6} /></td></tr>
              ) : batches.length === 0 ? (
                <tr><td colSpan={7}><EmptyState message={open ? 'Nothing needs action here' : 'Nothing done yet'} /></td></tr>
              ) : batches.map((b) => (
                <tr key={b.uuid} className={cn('border-b border-border/20 hover:bg-muted/10', selected[b.uuid] && 'bg-primary/5')}>
                  {open && canAct && (
                    <td className="px-4 py-3"><input type="checkbox" checked={!!selected[b.uuid]} onChange={() => toggle(b)} aria-label={`Select ${b.product_name}`} /></td>
                  )}
                  <td className="px-4 py-3">
                    <div className="font-bold text-xs">{b.product_name}</div>
                    <div className="text-[10px] text-muted-foreground font-mono">{b.product_code}</div>
                  </td>
                  <td className="px-4 py-3 text-xs font-bold">{fmt(b.available_quantity, 3).replace(/\.?0+$/, '')} {b.unit}</td>
                  <td className="px-4 py-3 text-xs">{currency} {fmt(b.cost_value)}</td>
                  <td className="px-4 py-3 text-xs">
                    <div className={cn('font-bold', b.days_left <= 0 ? 'text-rose-600' : b.days_left <= 7 ? 'text-amber-600' : '')}>{fmtDate(b.expiry_date)}</div>
                    <div className="text-[10px] text-muted-foreground">{b.days_left <= 0 ? `expired ${daysText(b.days_left)}` : `expires ${daysText(b.days_left)}`}</div>
                  </td>
                  {open ? (
                    <td className="px-4 py-3 text-xs text-muted-foreground">{b.last_supplier_name || '—'}</td>
                  ) : (
                    <td className="px-4 py-3 text-xs">
                      <div className="font-bold">{DONE_LABEL[b.expiry_action ?? ''] ?? b.expiry_action}</div>
                      <div className="text-[10px] text-muted-foreground">{fmtDateTime(b.expiry_action_at)}{b.expiry_action_note ? ` · ${b.expiry_action_note}` : ''}</div>
                    </td>
                  )}
                  {open && canAct && (
                    <td className="px-4 py-3">
                      <select className={cn(selectCls, 'h-8 py-0 text-xs w-40')} value=""
                        onChange={(e) => { if (!e.target.value) return; setSelected({ [b.uuid]: b }); setAction(e.target.value as ExpiryAction); }}>
                        <option value="">Choose action…</option>
                        {(Object.keys(EXPIRY_ACTIONS) as ExpiryAction[]).map((a) => <option key={a} value={a}>{EXPIRY_ACTIONS[a].label}</option>)}
                      </select>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data?.meta && <Pagination meta={data.meta} page={page} onPage={setPage} />}
      </div>

      {action && (
        <ExpiryActionModal action={action} batches={chosen} currency={currency}
          onClose={() => setAction(null)}
          onDone={() => { setAction(null); setSelected({}); }} />
      )}
    </div>
  );
}

function ExpiryActionModal({ action, batches, currency, onClose, onDone }: {
  action: ExpiryAction; batches: ExpiryBatch[]; currency: string; onClose: () => void; onDone: () => void;
}) {
  const qc = useQueryClient();
  const A = EXPIRY_ACTIONS[action];
  const suppliers = [...new Set(batches.map((b) => b.last_supplier_uuid).filter(Boolean))];
  const sameSupplier = suppliers.length === 1 ? batches.find((b) => b.last_supplier_uuid)! : null;
  const [note, setNote] = useState('');
  const [supplierUuid, setSupplierUuid] = useState(sameSupplier?.last_supplier_uuid ?? '');
  const [supplierName, setSupplierName] = useState(sameSupplier?.last_supplier_name ?? '');
  const [settlement, setSettlement] = useState<'credit' | 'cash'>('credit');
  const [dueDate, setDueDate] = useState(inDays30);
  const [newDate, setNewDate] = useState('');
  const value = batches.reduce((s, b) => s + Number(b.cost_value), 0);

  const mutation = useMutation({
    mutationFn: () => expiryService.act({
      action,
      stock_uuids: batches.map((b) => b.uuid),
      note: note.trim() || undefined,
      ...(action === 'return' || action === 'replace' ? { supplier_uuid: supplierUuid } : {}),
      ...(action === 'return' ? { settlement, ...(settlement === 'credit' ? { due_date: dueDate } : {}) } : {}),
      ...(action === 'replace' || action === 'fix_date' ? { new_expiry_date: newDate } : {}),
    }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['expiry'] });
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['currentStock'] });
      qc.invalidateQueries({ queryKey: ['stockAdjustments'] });
      qc.invalidateQueries({ queryKey: ['credits'] });
      toast.success(`${A.label}: ${r.batches} batch${r.batches === 1 ? '' : 'es'} done${r.adjustments?.length ? ` (${r.adjustments.join(', ')})` : ''}`);
      onDone();
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { message?: string; details?: { message: string }[] } } };
      toast.error(err.response?.data?.details?.[0]?.message || err.response?.data?.message || 'Could not save');
    },
  });

  const ready =
    batches.length > 0 &&
    (action !== 'return' && action !== 'replace' || !!supplierUuid) &&
    (action !== 'replace' && action !== 'fix_date' || !!newDate) &&
    (action !== 'handled' || note.trim().length >= 2);

  return (
    <Modal title={`${A.label} · ${batches.length} batch${batches.length === 1 ? '' : 'es'}`} open onClose={onClose}>
      <div className="space-y-4">
        <p className="text-xs text-muted-foreground flex gap-2"><A.icon className={cn('w-4 h-4 shrink-0', A.tone)} />{A.help}</p>

        <div className="rounded-xl border border-border/40 max-h-40 overflow-y-auto divide-y divide-border/20">
          {batches.map((b) => (
            <div key={b.uuid} className="flex items-center justify-between px-3 py-2 text-xs">
              <span className="font-bold truncate">{b.product_name}</span>
              <span className="text-muted-foreground shrink-0 ml-2">
                {fmt(b.available_quantity, 3).replace(/\.?0+$/, '')} {b.unit} · exp {fmtDate(b.expiry_date)} · {currency} {fmt(b.cost_value)}
              </span>
            </div>
          ))}
        </div>
        {action !== 'handled' && action !== 'fix_date' && (
          <p className="text-xs font-bold">
            {action === 'dispose' && <>Loss recorded: <span className="text-rose-600">{currency} {fmt(value)}</span></>}
            {action === 'return' && <>The supplier owes you: <span className="text-sky-600">{currency} {fmt(value)}</span></>}
            {action === 'replace' && <>Goods swapped at cost {currency} {fmt(value)}; no money changes hands</>}
          </p>
        )}

        {(action === 'return' || action === 'replace') && (
          <Field label="Supplier" required>
            <SupplierSearchSelect value={supplierUuid} label={supplierName} onChange={(uuid, name) => { setSupplierUuid(uuid); setSupplierName(name); }} />
          </Field>
        )}
        {action === 'return' && (
          <Field label="How the supplier pays" required>
            <div className="grid grid-cols-2 gap-2">
              {([['credit', 'Later (credit to collect)'], ['cash', 'Cash now']] as const).map(([k, l]) => (
                <button key={k} type="button" onClick={() => setSettlement(k)}
                  className={cn('h-10 rounded-xl border text-xs font-bold', settlement === k ? 'border-primary bg-primary/5 text-primary' : 'border-border/50 text-muted-foreground')}>
                  {l}
                </button>
              ))}
            </div>
          </Field>
        )}
        {action === 'return' && settlement === 'credit' && (
          <Field label="Collect by">
            <input type="date" className={inputCls} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
        )}
        {(action === 'replace' || action === 'fix_date') && (
          <Field label={action === 'replace' ? 'Expiry date of the new goods' : 'Correct expiry date'} required>
            <input type="date" className={inputCls} value={newDate} onChange={(e) => setNewDate(e.target.value)} />
          </Field>
        )}
        {action !== 'fix_date' && (
          <Field label={action === 'handled' ? 'What was done' : 'Note'} required={action === 'handled'}>
            <input className={inputCls} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)}
              placeholder={action === 'handled' ? 'e.g. selling at 30% off until gone' : 'optional'} />
          </Field>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => mutation.mutate()} disabled={!ready || mutation.isPending}>
            {mutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}{A.label}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function InventoryPage() {
  const [tab, setTab] = useState<Tab>('stock');
  const { activeBusiness, activeBranch } = useBusinessStore();
  const businessId = activeBusiness?.uuid ?? '';

  const tabs: { key: Tab; label: string; icon: React.ElementType }[] = [
    { key: 'stock', label: 'Stock Levels', icon: Boxes },
    { key: 'expiry', label: 'Expiry', icon: Clock },
    { key: 'movements', label: 'Movements', icon: History },
    { key: 'adjustments', label: 'Adjustments', icon: ClipboardList },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Inventory"
        description="Monitor stock levels, track all movements, and manage stock adjustments with approval workflow."
      />

      <StockPlan branchId={activeBranch?.uuid ?? null} />

      {/* Tab bar */}
      <div className="flex items-center gap-1 border-b border-border/40 mb-6">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              'flex items-center gap-2 px-4 py-3 text-xs font-bold uppercase tracking-widest relative transition-colors',
              tab === t.key ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <t.icon className="w-3.5 h-3.5" />
            {t.label}
            {tab === t.key && (
              <motion.div layoutId="invTab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-full" />
            )}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <AnimatePresence mode="wait">
        {tab === 'stock' && (
          <motion.div key="stock" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
            <StockTab businessId={businessId} branchId={activeBranch?.uuid} />
          </motion.div>
        )}
        {tab === 'expiry' && (
          <motion.div key="expiry" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
            <ExpiryTab branchId={activeBranch?.uuid} />
          </motion.div>
        )}
        {tab === 'movements' && (
          <motion.div key="movements" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
            <MovementsTab />
          </motion.div>
        )}
        {tab === 'adjustments' && (
          <motion.div key="adjustments" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
            <AdjustmentsTab activeBranchId={activeBranch?.uuid} />
          </motion.div>
        )}
      </AnimatePresence>
    </PageContainer>
  );
}
