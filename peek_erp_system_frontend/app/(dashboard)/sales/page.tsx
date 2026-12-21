'use client';

import { Pagination } from '@/components/ui/Pagination';
import {
  useState, useRef, useEffect, useCallback, KeyboardEvent,
} from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShoppingCart, User, Search, X, Plus, Minus, Trash2, Check,
  ChevronRight, Banknote, CreditCard, Building2, FileText,
  History, Receipt, Loader2, UserPlus, Save, Zap, Package,
  CalendarDays, KeyRound, ChevronDown, AlertTriangle, RefreshCw,
  Eye, Ban, Clock, RotateCcw, Printer, ClipboardCheck, Timer,
  Pencil, Star, Award, Gift, Layers,
} from 'lucide-react';
import type { CartItemInstallment } from '@/types/installment.types';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useBusinessStore } from '@/store/business.store';
import { useFinanceBanks } from '@/hooks/usePurchases';
import {
  useStockSearch, useCustomerSearch, useCreateSale, useSaveDraft,
  useCompleteDraft, useCancelSale, useCreateCustomer, useSales, useSaleDetail,
  useCreateReturn, useCheckoutQueue, useCheckoutSale,
} from '@/hooks/useSales';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SALE_KEYS } from '@/hooks/useSales';
import { useSocket } from '@/providers/SocketProvider';
import { useAuthStore } from '@/store/authStore';
import { pairCustomerDisplay, getCustomerDisplayStatus } from '@/services/customerDisplay.service';
import {
  AnyCartItem,
  CartItem,
  SaleSuggestion,
  NonStockCartItem,
  Sale,
  SalePaymentMethod,
  StockSearchResult,
  CreateReturnItemPayload,
  RefundMethod,
  ReturnCondition,
} from '@/types/sales.types';
import { Customer } from '@/types/crm.types';
import { useSuggestions } from '@/hooks/useSuggestions';
import { SuggestionBox } from './SuggestionBox';
import { encodePriceCode } from '@/utils/priceCode';
import { checkPrice, usePricingRules } from '@/utils/pricing';
import { usePrintContext } from '@/hooks/usePrintContext';
import { printSaleInvoice, type PrintContext } from '@/utils/printDocument';
import type { Quotation } from '@/types/quotation.types';
import { QuotationDialog } from './QuotationDialog';
import { QuotationsTab } from './QuotationsTab';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (n: number | string | undefined | null) =>
  Number(n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const today = () => new Date().toISOString().slice(0, 10);

/** Resolve product name from a SaleItem — tries direct product, then stock→product, then UUID */
function itemName(item: import('@/types/sales.types').SaleItem): string {
  return item.product?.name ?? item.stock?.product?.name ?? item.stock_uuid;
}
function itemSku(item: import('@/types/sales.types').SaleItem): string | null | undefined {
  return item.product?.sku ?? item.stock?.product?.sku;
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    completed: 'bg-emerald-500/15 text-emerald-600 border-emerald-200',
    draft:     'bg-amber-500/15 text-amber-600 border-amber-200',
    cancelled: 'bg-red-500/15 text-red-600 border-red-200',
    returned:  'bg-purple-500/15 text-purple-600 border-purple-200',
    partially_returned: 'bg-blue-500/15 text-blue-600 border-blue-200',
  };
  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-widest border', map[status] ?? 'bg-muted text-muted-foreground border-border')}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

// ─── Customer Selector ────────────────────────────────────────────────────────

function CustomerBar({
  selected, onSelect, onClear,
}: {
  selected: Customer | 'walkin' | null;
  onSelect: (c: Customer | 'walkin') => void;
  onClear: () => void;
}) {
  const [query, setQuery] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const { data: results = [], isFetching } = useCustomerSearch(query);
  const createCustomer = useCreateCustomer();

  useEffect(() => {
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, []);

  async function handleCreate() {
    if (!newName.trim()) { toast.error('Name is required'); return; }
    try {
      const c = await createCustomer.mutateAsync({ name: newName.trim(), phone: newPhone || undefined, email: newEmail || undefined });
      onSelect(c);
      setShowCreate(false);
      setOpen(false);
      setNewName(''); setNewPhone(''); setNewEmail('');
    } catch { /* toast handled by hook */ }
  }

  if (selected) {
    const isWalkin = selected === 'walkin';
    const cust = isWalkin ? null : selected;
    const points = cust?.loyalty?.points_balance ?? 0;
    const badge = cust?.badge;

    const badgeStyle: Record<string, { bg: string; text: string; icon: React.ElementType }> = {
      silver:   { bg: 'bg-slate-400/10 border-slate-400/30',   text: 'text-slate-500',  icon: Award },
      bronze:   { bg: 'bg-amber-700/10 border-amber-700/30',   text: 'text-amber-700',  icon: Award },
      gold:     { bg: 'bg-yellow-400/10 border-yellow-400/30', text: 'text-yellow-600', icon: Star  },
      platinum: { bg: 'bg-cyan-500/10 border-cyan-500/30',     text: 'text-cyan-600',   icon: Star  },
      diamond:  { bg: 'bg-violet-500/10 border-violet-500/30', text: 'text-violet-600', icon: Zap   },
    };
    const bs = badge ? (badgeStyle[badge.toLowerCase()] ?? badgeStyle.bronze) : null;
    const BadgeIcon = bs?.icon;

    return (
      <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-primary/30 bg-primary/5">
        <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center shrink-0">
          <User className="w-4 h-4 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-bold truncate">{isWalkin ? 'Walk-in Customer' : cust!.name}</p>
            {badge && bs && BadgeIcon && (
              <span className={cn('inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full border text-[9px] font-black uppercase tracking-wide', bs.bg, bs.text)}>
                <BadgeIcon className="w-2.5 h-2.5" />
                {badge}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            {cust?.phone && <p className="text-[10px] text-muted-foreground">{cust.phone}</p>}
            {points > 0 && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-primary">
                <Gift className="w-2.5 h-2.5" />
                {points.toLocaleString()} pts
              </span>
            )}
          </div>
        </div>
        <button onClick={onClear} className="text-muted-foreground/40 hover:text-destructive transition-colors shrink-0">
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div ref={ref} className="relative">
      <div className="flex gap-2">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/50 pointer-events-none" />
          <input
            className="w-full pl-8 pr-3 h-10 rounded-xl border border-border/50 bg-background/50 text-sm placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-primary/50 focus:border-primary/40"
            placeholder="Search customer by name or phone…"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
          />
          {isFetching && (
            <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 animate-spin text-primary/50" />
          )}
        </div>
        <button
          onClick={() => { onSelect('walkin'); setOpen(false); }}
          className="flex items-center gap-1.5 px-3 h-10 rounded-xl border border-border/50 bg-muted/40 hover:bg-primary/5 hover:border-primary/30 text-xs font-bold text-muted-foreground hover:text-primary transition-all whitespace-nowrap"
        >
          <Zap className="w-3 h-3" /> Walk-in
        </button>
      </div>

      <AnimatePresence>
        {open && (query.length > 0 || showCreate) && (
          <motion.div
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
            className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-popover border border-border/60 rounded-2xl shadow-xl overflow-hidden"
          >
            {!showCreate ? (
              <>
                <div className="max-h-52 overflow-y-auto">
                  {results.length === 0 && !isFetching && (
                    <div className="px-4 py-3 text-xs text-muted-foreground">No customers found</div>
                  )}
                  {results.map((c) => (
                    <button
                      key={c.uuid}
                      onClick={() => { onSelect(c); setOpen(false); setQuery(''); }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-muted/60 transition-colors text-left"
                    >
                      <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                        <User className="w-3.5 h-3.5 text-primary/70" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold">{c.name}</p>
                        {c.phone && <p className="text-[10px] text-muted-foreground">{c.phone}</p>}
                      </div>
                    </button>
                  ))}
                </div>
                <div className="border-t border-border/40 p-2">
                  <button
                    onClick={() => {
                      // Pre-fill phone if the query looks like a phone number, otherwise pre-fill name
                      const isPhone = /^[+\d\s\-()]{5,}$/.test(query.trim());
                      if (isPhone) setNewPhone(query.trim());
                      else setNewName(query.trim());
                      setShowCreate(true);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-primary/5 text-xs font-bold text-primary transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Create new customer
                    {query.trim() && (
                      <span className="ml-auto text-[9px] text-muted-foreground font-normal">
                        pre-fill &quot;{query.trim()}&quot;
                      </span>
                    )}
                  </button>
                </div>
              </>
            ) : (
              <div className="p-4 space-y-3">
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">New Customer</p>
                <Input placeholder="Name *" value={newName} onChange={(e) => setNewName(e.target.value)} className="h-9 text-sm" />
                <Input placeholder="Phone" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} className="h-9 text-sm" />
                <Input placeholder="Email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className="h-9 text-sm" />
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleCreate} disabled={createCustomer.isPending} className="flex-1 h-9">
                    {createCustomer.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Check className="w-3 h-3 mr-1" />}
                    Create & Select
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => { setShowCreate(false); setNewName(''); setNewPhone(''); setNewEmail(''); }} className="h-9">Cancel</Button>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Product Search + Item Add ────────────────────────────────────────────────

interface ItemFormState {
  stock: StockSearchResult | null;
  quantity: string;
  discount: string;
  selling_price: string;
}

const EMPTY_FORM: ItemFormState = { stock: null, quantity: '', discount: '0', selling_price: '' };

function ProductInput({
  branchId,
  cart,
  onAdd,
}: {
  branchId?: string | null;
  cart: AnyCartItem[];
  onAdd: (item: CartItem) => void;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<ItemFormState>(EMPTY_FORM);
  const dropRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const qtyRef = useRef<HTMLInputElement>(null);
  const discRef = useRef<HTMLInputElement>(null);

  const { data: results = [], isFetching } = useStockSearch(query, branchId);

  // Close dropdown on outside click
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, []);

  const pricing = usePricingRules();

  function selectStock(stock: StockSearchResult) {
    const inCartQty =
      cart
        .filter((c): c is CartItem => 'stock_uuid' in c)
        .find((c) => c.stock_uuid === stock.uuid)?.quantity ?? 0;
    const remainingQty = stock.available_quantity - inCartQty;
    if (remainingQty <= 0) {
      toast.error('All available stock is already in the bill');
      return;
    }
    // Patch the stock object so add-form validation uses the true remaining qty
    const patchedStock = { ...stock, available_quantity: remainingQty };
    setForm({ stock: patchedStock, quantity: '1', discount: '0', selling_price: String(stock.selling_price) });
    setQuery('');
    setOpen(false);
    setTimeout(() => qtyRef.current?.focus(), 50);
  }

  function handleAdd() {
    if (!form.stock) return;
    const qty = parseFloat(form.quantity);
    const disc = parseFloat(form.discount) || 0;
    const sp = parseFloat(form.selling_price);

    if (!qty || qty <= 0) { toast.error('Enter a valid quantity'); qtyRef.current?.focus(); return; }
    if (qty > form.stock.available_quantity) {
      toast.error(`Only ${form.stock.available_quantity} units available`);
      qtyRef.current?.focus(); return;
    }
    if (!sp || sp <= 0) { toast.error('Selling price must be positive'); return; }
    const priceCheck = checkPrice(
      {
        name: form.stock.product.name,
        listPrice: Number(form.stock.selling_price),
        cost: Number(form.stock.purchase_price),
        minPrice: Number(form.stock.min_price),
        price: sp,
        discount: disc,
      },
      pricing,
    );
    if (priceCheck.error) { toast.error(priceCheck.error); return; }
    if (priceCheck.warning) toast.warning(priceCheck.warning, { duration: 8000 });

    onAdd({
      stock_uuid: form.stock.uuid,
      product_uuid: form.stock.product_uuid,
      product_name: form.stock.product.name,
      product_sku: form.stock.product.sku,
      product_unit: form.stock.product.unit,
      selling_price: sp,
      list_price: Number(form.stock.selling_price),
      min_price: form.stock.min_price,
      purchase_price: form.stock.purchase_price,
      expiry_date: form.stock.expiry_date,
      available_quantity: form.stock.available_quantity,
      quantity: qty,
      discount_per_unit: disc,
      is_installment_enabled: form.stock.product.is_installment_enabled ?? false,
    });

    setForm(EMPTY_FORM);
    setTimeout(() => searchRef.current?.focus(), 30);
  }

  function onSearchKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') { setOpen(false); setQuery(''); }
    if ((e.key === 'Enter' || e.key === 'ArrowDown') && results.length > 0) {
      e.preventDefault();
      selectStock(results[0]);
    }
  }

  function onQtyKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') { e.preventDefault(); discRef.current?.focus(); }
    if (e.key === 'Escape') { setForm(EMPTY_FORM); searchRef.current?.focus(); }
  }

  function onDiscKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') { e.preventDefault(); handleAdd(); }
    if (e.key === 'Escape') { setForm(EMPTY_FORM); searchRef.current?.focus(); }
  }

  const itemTotal = form.stock
    ? (parseFloat(form.selling_price || '0') - parseFloat(form.discount || '0')) *
      parseFloat(form.quantity || '0')
    : 0;

  return (
    <div className="space-y-2">
      {/* Search bar */}
      <div ref={dropRef} className="relative">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/40 pointer-events-none" />
          <input
            ref={searchRef}
            className="w-full pl-9 pr-10 h-12 rounded-xl border border-border/60 bg-background/60 text-sm font-medium placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
            placeholder="Scan barcode or type product name / SKU…"
            value={query}
            autoFocus
            onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
            onFocus={() => query && setOpen(true)}
            onKeyDown={onSearchKey}
          />
          {isFetching && (
            <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-primary/40" />
          )}
          {query && !isFetching && (
            <button onClick={() => { setQuery(''); setOpen(false); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground/50 hover:text-foreground">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <AnimatePresence>
          {open && query.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
              className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-popover border border-border/60 rounded-2xl shadow-2xl max-h-64 overflow-y-auto"
            >
              {results.length === 0 && !isFetching && (
                <div className="flex flex-col items-center py-6 text-muted-foreground/60">
                  <Package className="w-7 h-7 mb-1.5" />
                  <p className="text-xs">No products found</p>
                </div>
              )}
              {results.map((s) => {
                // Subtract qty already in cart for this batch so the buyer sees true remaining
                const inCartQty =
                  cart
                    .filter((c): c is CartItem => 'stock_uuid' in c)
                    .find((c) => c.stock_uuid === s.uuid)?.quantity ?? 0;
                const displayQty = s.available_quantity - inCartQty;
                const fullyInCart = displayQty <= 0;

                return (
                  <button
                    key={s.uuid}
                    onClick={() => !fullyInCart && selectStock(s)}
                    disabled={fullyInCart}
                    className={cn(
                      'w-full flex items-start gap-3 px-4 py-3 transition-colors text-left border-b border-border/20 last:border-0',
                      fullyInCart
                        ? 'opacity-50 cursor-not-allowed bg-muted/20'
                        : 'hover:bg-muted/50',
                    )}
                  >
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                      <Package className="w-4 h-4 text-primary/60" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold truncate">{s.product.name}</p>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5">
                        {s.product.sku && <span className="text-[9px] text-muted-foreground font-mono">{s.product.sku}</span>}
                        <span className="text-[9px] text-emerald-600 font-bold">{fmt(s.selling_price)}</span>
                        <span className={cn(
                          'text-[9px] font-semibold',
                          inCartQty > 0 ? 'text-amber-600' : 'text-muted-foreground',
                        )}>
                          {displayQty} {s.product.unit ?? 'units'}
                          {inCartQty > 0 && ` (${inCartQty} in bill)`}
                        </span>
                        {s.expiry_date && (
                          <span className="text-[9px] text-amber-600">Exp: {s.expiry_date}</span>
                        )}
                        {s.purchase_price && (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-mono text-primary/70 bg-primary/5 px-1 rounded">
                            <KeyRound className="w-2 h-2" />{encodePriceCode(s.purchase_price)}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-[9px] font-bold text-muted-foreground/50 mt-0.5 shrink-0">
                      {fullyInCart ? 'in bill' : '↵ Select'}
                    </span>
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Inline add form (appears when product is selected) */}
      <AnimatePresence>
        {form.stock && (
          <motion.div
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="p-4 rounded-xl border border-primary/25 bg-primary/5 space-y-3">
              {/* Product header */}
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold truncate">{form.stock.product.name}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[9px] text-muted-foreground">
                      Available: <span className="font-bold text-foreground">{form.stock.available_quantity}</span>
                    </span>
                    {form.stock.expiry_date && (
                      <span className="text-[9px] text-amber-600">
                        <CalendarDays className="w-2.5 h-2.5 inline mr-0.5" />
                        Exp: {form.stock.expiry_date}
                      </span>
                    )}
                  </div>
                </div>
                <button onClick={() => { setForm(EMPTY_FORM); searchRef.current?.focus(); }} className="text-muted-foreground/40 hover:text-destructive">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Input row */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1 block">
                    Quantity *
                  </label>
                  <input
                    ref={qtyRef}
                    type="number" min="0.001" step="0.001"
                    className="w-full h-9 rounded-lg border border-border/50 bg-background px-2.5 text-sm font-bold focus:outline-none focus:ring-1 focus:ring-primary/50 text-center"
                    value={form.quantity}
                    onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
                    onKeyDown={onQtyKey}
                    placeholder="0"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1 block">
                    Price
                  </label>
                  <input
                    type="number" min="0" step="0.01"
                    className="w-full h-9 rounded-lg border border-border/50 bg-background px-2.5 text-sm font-medium focus:outline-none focus:ring-1 focus:ring-primary/50 text-center"
                    value={form.selling_price}
                    onChange={(e) => setForm((f) => ({ ...f, selling_price: e.target.value }))}
                    onKeyDown={onQtyKey}
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1 block">
                    Disc/Unit
                  </label>
                  <input
                    ref={discRef}
                    type="number" min="0" step="0.01"
                    className="w-full h-9 rounded-lg border border-border/50 bg-background px-2.5 text-sm font-medium focus:outline-none focus:ring-1 focus:ring-primary/50 text-center"
                    value={form.discount}
                    onChange={(e) => setForm((f) => ({ ...f, discount: e.target.value }))}
                    onKeyDown={onDiscKey}
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                  Item total: <span className="font-bold text-foreground">{fmt(itemTotal)}</span>
                </p>
                <button
                  onClick={handleAdd}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-colors"
                >
                  <Plus className="w-3 h-3" /> Add to Bill  <span className="opacity-60 ml-0.5">(↵)</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Cart List ────────────────────────────────────────────────────────────────

// ─── Installment panel inside a cart item edit row ────────────────────────────

function InstallmentCartPanel({
  item,
  onUpdate,
}: {
  item: CartItem;
  idx: number;
  onUpdate: (hp: CartItemInstallment | null) => void;
}) {
  const fullPrice = item.installment?.full_selling_price ?? item.selling_price;
  const [dp, setDp] = useState(String(item.installment?.down_payment ?? ''));
  const [pm, setPm] = useState(String(item.installment?.period_months ?? '12'));
  const [rate, setRate] = useState(String(item.installment?.interest_rate ?? '0'));
  const [emi, setEmi] = useState(String(item.installment?.monthly_payment ?? ''));

  function recalcEmi(dpVal: string, pmVal: string, rateVal: string) {
    const p = fullPrice - (parseFloat(dpVal) || 0);
    const n = parseInt(pmVal) || 12;
    const r = (parseFloat(rateVal) || 0) / 100 / 12;
    if (p <= 0) return '';
    return r === 0 ? (p / n).toFixed(2)
      : ((p * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1)).toFixed(2);
  }

  function apply() {
    const dpN = parseFloat(dp);
    const pmN = parseInt(pm);
    const emiN = parseFloat(emi);
    const rateN = parseFloat(rate) || 0;
    if (!dpN || dpN < 0 || dpN >= fullPrice) { toast.error('Invalid down payment'); return; }
    if (!pmN || pmN < 1) { toast.error('Invalid period'); return; }
    if (!emiN || emiN <= 0) { toast.error('Enter or calculate EMI'); return; }
    const totalPayable = dpN + emiN * pmN;
    onUpdate({ plan_uuid: item.installment?.plan_uuid ?? null, full_selling_price: fullPrice, down_payment: dpN, period_months: pmN, interest_rate: rateN, monthly_payment: emiN, total_payable: totalPayable });
    toast.success(`HP plan set: ${pmN} × ${fmt(emiN)}/mo`);
  }

  return (
    <div className="px-2.5 pb-2.5 space-y-2 border-t border-violet-300/30">
      <p className="text-[9px] text-violet-600 font-bold mt-1.5">
        Full price: {fmt(fullPrice)} — enter HP terms
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        {[
          { label: 'Down Payment', val: dp, set: (v: string) => { setDp(v); setEmi(recalcEmi(v, pm, rate)); }, type: 'number' },
          { label: 'Months', val: pm, set: (v: string) => { setPm(v); setEmi(recalcEmi(dp, v, rate)); }, type: 'number' },
          { label: 'Annual Rate %', val: rate, set: (v: string) => { setRate(v); setEmi(recalcEmi(dp, pm, v)); }, type: 'number' },
          { label: 'Monthly EMI', val: emi, set: (v: string) => { setEmi(v); setRate('0'); }, type: 'number' },
        ].map(({ label, val, set, type }) => (
          <div key={label}>
            <label className="text-[8px] font-bold text-violet-600 uppercase tracking-wider block mb-0.5">{label}</label>
            <input
              type={type}
              min="0"
              step="0.01"
              value={val}
              onChange={(e) => set(e.target.value)}
              className="w-full h-7 rounded-md border border-violet-300/40 bg-background px-2 text-xs tabular-nums focus:outline-none focus:ring-1 focus:ring-violet-400/50"
            />
          </div>
        ))}
      </div>
      {emi && dp && pm && (
        <div className="text-[9px] text-violet-700 dark:text-violet-400 bg-violet-600/10 rounded-md px-2 py-1.5 flex gap-3 flex-wrap">
          <span>Down: <b>{fmt(parseFloat(dp) || 0)}</b></span>
          <span>EMI: <b>{fmt(parseFloat(emi) || 0)}/mo</b></span>
          <span>Total: <b>{fmt((parseFloat(dp) || 0) + (parseFloat(emi) || 0) * (parseInt(pm) || 0))}</b></span>
        </div>
      )}
      <button onClick={apply} className="w-full h-7 rounded-md bg-violet-600 text-white text-[10px] font-bold hover:bg-violet-700 transition-colors">
        Apply HP Plan
      </button>
    </div>
  );
}

function CartList({
  cart,
  onRemove,
  onQtyChange,
  onEditItem,
}: {
  cart: AnyCartItem[];
  onRemove: (idx: number) => void;
  onQtyChange: (idx: number, qty: number) => void;
  onEditItem: (idx: number, patch: Partial<AnyCartItem>) => void;
}) {
  // The till must not offer what the plan of the business does not include
  const installmentsLocked = useAuthStore((st) => st.user?.lockedModules?.includes('installments') ?? false);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({ quantity: '', selling_price: '', discount_per_unit: '' });
  const pricing = usePricingRules();

  /** the price rule for a cart line at the given price and discount (cost unknown = nothing to check) */
  function priceCheckFor(item: AnyCartItem, price: number, disc: number) {
    if ('stock_uuid' in item) {
      if (item.use_installment || !(Number(item.purchase_price) > 0)) return {};
      return checkPrice({
        name: item.product_name,
        listPrice: Number(item.list_price ?? item.selling_price),
        cost: Number(item.purchase_price),
        minPrice: Number(item.min_price),
        price,
        discount: disc,
      }, pricing);
    }
    if (!(Number(item.cost_per_unit) > 0)) return {};
    return checkPrice({ name: item.name, listPrice: Number(item.selling_price), cost: Number(item.cost_per_unit), price, discount: disc }, pricing);
  }

  function startEdit(idx: number) {
    const item = cart[idx];
    setEditForm({
      quantity: String(item.quantity),
      selling_price: String(item.selling_price),
      discount_per_unit: String(item.discount_per_unit),
    });
    setEditingIdx(idx);
  }

  function commitEdit(idx: number) {
    const item = cart[idx];
    const qty = parseFloat(editForm.quantity);
    const price = parseFloat(editForm.selling_price);
    const disc = parseFloat(editForm.discount_per_unit);

    if (isNaN(qty) || qty <= 0) { toast.error('Quantity must be positive'); return; }
    if ('available_quantity' in item && qty > item.available_quantity) {
      toast.error(`Max available: ${item.available_quantity}`);
      return;
    }
    if (isNaN(price) || price < 0) { toast.error('Invalid price'); return; }
    if (isNaN(disc) || disc < 0 || disc > price) { toast.error('Discount cannot exceed price'); return; }
    const check = priceCheckFor(item, price, disc);
    if (check.error) { toast.error(check.error); return; }
    if (check.warning) toast.warning(check.warning, { duration: 8000 });

    onEditItem(idx, { quantity: qty, selling_price: price, discount_per_unit: disc });
    setEditingIdx(null);
  }

  if (cart.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[180px] text-center gap-2 text-muted-foreground/40 py-10">
        <ShoppingCart className="w-10 h-10" />
        <p className="text-sm font-semibold">Cart is empty</p>
        <p className="text-xs">Search for a product above to add it</p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-border/30">
      <AnimatePresence initial={false}>
        {cart.map((item, idx) => {
          const lineTotal = (item.selling_price - item.discount_per_unit) * item.quantity;
          const isEditing = editingIdx === idx;

          return (
            <motion.div
              key={`${'stock_uuid' in item ? item.stock_uuid : item.temp_id}-${idx}`}
              layout
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, height: 0, overflow: 'hidden' }}
              className={cn(
                'group transition-colors',
                isEditing ? 'bg-primary/5 border-l-2 border-primary' : 'hover:bg-muted/30',
              )}
            >
              {/* Normal row */}
              {!isEditing ? (
                <div className="flex items-center gap-3 px-4 py-3">
                  {/* Row number */}
                  <span className="shrink-0 w-5 h-5 rounded-full bg-muted text-muted-foreground text-[10px] font-black flex items-center justify-center">
                    {idx + 1}
                  </span>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-bold truncate leading-tight">
                        {'stock_uuid' in item ? item.product_name : item.name}
                      </p>
                      {'stock_uuid' in item && item.use_installment && item.installment && (
                        <span className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/40 border border-violet-300/40 text-[8px] font-black text-violet-700 dark:text-violet-400 uppercase tracking-wide">
                          <CreditCard className="w-2 h-2" /> HP
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                      {'stock_uuid' in item && item.use_installment && item.installment ? (
                        <>
                          <span className="text-violet-600 font-medium">↓ {fmt(item.installment.down_payment)} down</span>
                          <span className="text-violet-600">{item.installment.period_months}mo × {fmt(item.installment.monthly_payment)}</span>
                        </>
                      ) : (
                        <>
                          <span className="tabular-nums">{fmt(item.selling_price)}</span>
                          {item.discount_per_unit > 0 && (
                            <span className="text-emerald-600 font-medium">−{fmt(item.discount_per_unit)} disc</span>
                          )}
                        </>
                      )}
                      {'stock_uuid' in item && item.expiry_date && (
                        <span className="text-amber-600">Exp: {item.expiry_date}</span>
                      )}
                    </div>
                  </div>

                  {/* Qty stepper */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => item.quantity > 1 ? onQtyChange(idx, item.quantity - 1) : onRemove(idx)}
                      className="w-6 h-6 rounded-md bg-muted flex items-center justify-center hover:bg-destructive/10 hover:text-destructive transition-colors"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-8 text-center text-sm font-black tabular-nums">{item.quantity}</span>
                    <button
                      onClick={() => {
                        if ('stock_uuid' in item) {
                          if (item.quantity < item.available_quantity) {
                            onQtyChange(idx, item.quantity + 1);
                          } else {
                            toast.error(`Max ${item.available_quantity} in stock`);
                          }
                          return;
                        }
                        onQtyChange(idx, item.quantity + 1);
                      }}
                      className="w-6 h-6 rounded-md bg-muted flex items-center justify-center hover:bg-primary/10 hover:text-primary transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <p className="w-20 text-right text-sm font-black tabular-nums shrink-0">{fmt(lineTotal)}</p>

                  {/* Actions (visible on hover) */}
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                    <button
                      onClick={() => startEdit(idx)}
                      className="w-6 h-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                      title="Edit item"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => onRemove(idx)}
                      className="w-6 h-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                      title="Remove"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ) : (
                /* Edit row */
                <div className="px-4 py-3 space-y-2.5">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-xs font-black text-primary truncate max-w-[200px]">
                      {'stock_uuid' in item ? item.product_name : item.name}
                    </p>
                    <span className="text-[10px] text-muted-foreground">Editing</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide block mb-1">Qty</label>
                      <input
                        type="number"
                        min="0.001"
                        step="0.001"
                        value={editForm.quantity}
                        onChange={(e) => setEditForm((f) => ({ ...f, quantity: e.target.value }))}
                        className="w-full h-8 rounded-lg border border-border bg-background px-2 text-sm font-bold text-center tabular-nums focus:outline-none focus:ring-1 focus:ring-primary/50"
                        autoFocus
                        onKeyDown={(e) => e.key === 'Enter' && commitEdit(idx)}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide block mb-1">Unit Price</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={editForm.selling_price}
                        onChange={(e) => setEditForm((f) => ({ ...f, selling_price: e.target.value }))}
                        className="w-full h-8 rounded-lg border border-border bg-background px-2 text-sm tabular-nums focus:outline-none focus:ring-1 focus:ring-primary/50"
                        onKeyDown={(e) => e.key === 'Enter' && commitEdit(idx)}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide block mb-1">Discount</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={editForm.discount_per_unit}
                        onChange={(e) => setEditForm((f) => ({ ...f, discount_per_unit: e.target.value }))}
                        className="w-full h-8 rounded-lg border border-border bg-background px-2 text-sm tabular-nums focus:outline-none focus:ring-1 focus:ring-primary/50"
                        onKeyDown={(e) => e.key === 'Enter' && commitEdit(idx)}
                      />
                    </div>
                  </div>
                  <PriceHint
                    item={item}
                    price={parseFloat(editForm.selling_price)}
                    disc={parseFloat(editForm.discount_per_unit) || 0}
                    check={priceCheckFor(item, parseFloat(editForm.selling_price), parseFloat(editForm.discount_per_unit) || 0)}
                    isOwner={pricing.isOwner}
                  />

                  {/* Installment toggle — only for HP-eligible items */}
                  {'stock_uuid' in item && item.is_installment_enabled && !installmentsLocked && (
                    <div className="rounded-lg border border-violet-300/40 bg-violet-50/40 dark:bg-violet-950/20 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => {
                          setEditForm((f) => ({ ...f }));
                          onEditItem(idx, { use_installment: !item.use_installment, installment: null });
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-2 text-left"
                      >
                        <span className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-violet-700 dark:text-violet-400">
                          <CreditCard className="w-3 h-3" /> Hire Purchase
                        </span>
                        <div className={cn(
                          'w-8 h-4 rounded-full flex items-center transition-colors',
                          item.use_installment ? 'bg-violet-600 justify-end pr-0.5' : 'bg-muted justify-start pl-0.5',
                        )}>
                          <div className="w-3 h-3 rounded-full bg-white shadow-sm" />
                        </div>
                      </button>
                      {item.use_installment && (
                        <InstallmentCartPanel
                          item={item}
                          idx={idx}
                          onUpdate={(hp) =>
                            onEditItem(idx, {
                              installment: hp,
                              selling_price: hp ? hp.down_payment : item.selling_price,
                            })}
                        />
                      )}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button
                      onClick={() => commitEdit(idx)}
                      className="flex-1 h-8 rounded-xl bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-primary/90 transition-colors"
                    >
                      <Check className="w-3 h-3" /> Save
                    </button>
                    <button
                      onClick={() => setEditingIdx(null)}
                      className="h-8 px-4 rounded-xl border border-border bg-background text-xs font-bold hover:bg-muted/60 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

// ─── Payment Panel ────────────────────────────────────────────────────────────

type PayMode = SalePaymentMethod;

interface PaymentPanelProps {
  mode: PayMode | null;
  onMode: (m: PayMode) => void;
  details: Record<string, string>;
  onDetail: (k: string, v: string) => void;
  customer: Customer | 'walkin' | null;
  banks: Array<{ uuid: string; bank_name: string; account_number?: string }>;
  /** the bill total, to show what stays on credit */
  total: number;
}

/** Under the price and discount being edited: what is wrong, or for the owner the profit left */
function PriceHint({ item, price, disc, check, isOwner }: {
  item: AnyCartItem;
  price: number;
  disc: number;
  check: { error?: string; warning?: string };
  isOwner: boolean;
}) {
  if (isNaN(price)) return null;
  if (check.error) return <p className="text-[11px] font-bold text-rose-600">{check.error}</p>;
  const cost = 'stock_uuid' in item ? Number(item.purchase_price) : Number(item.cost_per_unit);
  if (!isOwner || !(cost > 0)) return null;
  const profit = price - disc - cost;
  const list = 'stock_uuid' in item ? Number(item.list_price ?? item.selling_price) : Number(item.selling_price);
  const full = list - cost;
  const given = full > 0 ? Math.max(0, Math.min(100, ((list - (price - disc)) / full) * 100)) : 0;
  return (
    <p className={cn('text-[11px] font-bold', check.warning ? 'text-amber-600' : 'text-muted-foreground')}>
      Cost {fmt(cost)} · profit left {fmt(profit)} per unit{given > 0 ? ` · ${given.toFixed(0)}% of the profit given` : ''}
    </p>
  );
}

const PAY_MODES: { id: PayMode; label: string; icon: React.ElementType; color: string }[] = [
  { id: 'cash',   label: 'Cash',         icon: Banknote,    color: 'emerald' },
  { id: 'bank',   label: 'Bank',         icon: Building2,   color: 'blue' },
  { id: 'credit', label: 'Credit',       icon: CreditCard,  color: 'amber' },
  { id: 'cheque', label: 'Cheque',       icon: FileText,    color: 'purple' },
];

function PaymentPanel({ mode, onMode, details, onDetail, customer, banks, total }: PaymentPanelProps) {
  const paidNow = Number(details.paid_now) || 0;
  const onCredit = Math.round((total - paidNow) * 100) / 100;
  return (
    <div className="space-y-3">
      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Payment Method</p>

      {/* Mode selector */}
      <div className="grid grid-cols-4 gap-1.5">
        {PAY_MODES.map((pm) => {
          const Icon = pm.icon;
          const active = mode === pm.id;
          const colorMap: Record<string, string> = {
            emerald: 'border-emerald-400 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400',
            blue: 'border-blue-400 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400',
            amber: 'border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400',
            purple: 'border-purple-400 bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-400',
          };
          return (
            <button
              key={pm.id}
              onClick={() => onMode(pm.id)}
              className={cn(
                'flex flex-col items-center gap-1.5 p-2 rounded-xl border-2 transition-all text-center',
                active ? colorMap[pm.color] : 'border-border/40 bg-muted/30 text-muted-foreground hover:border-border hover:bg-muted/60',
              )}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[9px] font-black uppercase tracking-widest leading-none">{pm.label}</span>
            </button>
          );
        })}
      </div>

      {/* Mode-specific fields */}
      <AnimatePresence mode="wait">
        {mode === 'bank' && (
          <motion.div key="bank" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-2">
            <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground block">Bank Account *</label>
            <select
              className="w-full h-10 rounded-xl border border-border/50 bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50"
              value={details.bank_uuid ?? ''}
              onChange={(e) => onDetail('bank_uuid', e.target.value)}
            >
              <option value="">Select bank…</option>
              {banks.map((b) => (
                <option key={b.uuid} value={b.uuid}>{b.bank_name}{b.account_number ? ` (${b.account_number})` : ''}</option>
              ))}
            </select>
          </motion.div>
        )}

        {mode === 'credit' && (
          <motion.div key="credit" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-2">
            {(!customer || customer === 'walkin') && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-200 text-amber-700 text-xs font-medium">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> A customer must be selected for credit sales
              </div>
            )}
            <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground block">Due Date *</label>
            <Input type="date" min={today()} value={details.due_date ?? ''} onChange={(e) => onDetail('due_date', e.target.value)} className="h-10" />
            <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground block pt-1">Paid now (optional)</label>
            <div className="flex gap-1.5">
              <Input type="number" min="0" step="0.01" placeholder="0.00" value={details.paid_now ?? ''}
                onChange={(e) => onDetail('paid_now', e.target.value)} className="h-10" />
              <div className="flex rounded-xl border border-border/50 p-0.5 shrink-0">
                {(['cash', 'bank'] as const).map((m) => (
                  <button key={m} type="button" onClick={() => onDetail('paid_now_method', m)}
                    className={cn('px-2.5 rounded-lg text-[10px] font-black uppercase',
                      (details.paid_now_method || 'cash') === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
                    {m}
                  </button>
                ))}
              </div>
            </div>
            {paidNow > 0 && details.paid_now_method === 'bank' && (
              <select
                className="w-full h-10 rounded-xl border border-border/50 bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50"
                value={details.bank_uuid ?? ''}
                onChange={(e) => onDetail('bank_uuid', e.target.value)}
              >
                <option value="">Select bank…</option>
                {banks.map((b) => (
                  <option key={b.uuid} value={b.uuid}>{b.bank_name}{b.account_number ? ` (${b.account_number})` : ''}</option>
                ))}
              </select>
            )}
            {paidNow > 0 && (
              <p className={cn('text-xs font-bold', onCredit <= 0 ? 'text-rose-600' : 'text-amber-700')}>
                {onCredit <= 0
                  ? 'This covers the whole bill: choose Cash or Bank instead.'
                  : `Paid now ${paidNow.toFixed(2)} · on credit ${onCredit.toFixed(2)}`}
              </p>
            )}
          </motion.div>
        )}

        {mode === 'cheque' && (
          <motion.div key="cheque" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1 block">Cheque No *</label>
                <Input placeholder="CHQ-001" value={details.cheque_no ?? ''} onChange={(e) => onDetail('cheque_no', e.target.value)} className="h-9" />
              </div>
              <div>
                <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1 block">Issued Date</label>
                <Input type="date" value={details.issued_date ?? today()} onChange={(e) => onDetail('issued_date', e.target.value)} className="h-9" />
              </div>
            </div>
            <div>
              <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1 block">Bank Account *</label>
              <select
                className="w-full h-9 rounded-xl border border-border/50 bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50"
                value={details.bank_uuid ?? ''}
                onChange={(e) => onDetail('bank_uuid', e.target.value)}
              >
                <option value="">Select bank…</option>
                {banks.map((b) => <option key={b.uuid} value={b.uuid}>{b.bank_name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1 block">Cheque Due Date</label>
              <Input type="date" value={details.cheque_due_date ?? ''} onChange={(e) => onDetail('cheque_due_date', e.target.value)} className="h-9" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Return Modal ─────────────────────────────────────────────────────────────

interface ReturnItemState {
  stock_uuid: string;
  product_name: string;
  sku?: string | null;
  originalQty: number;
  sellingPrice: number;
  discountPerUnit: number;
  enabled: boolean;
  returnQty: number;
  reason: string;
  condition: ReturnCondition;
}

function ReturnModal({
  sale,
  onClose,
  banks,
}: {
  sale: Sale;
  onClose: () => void;
  banks: { uuid: string; bank_name: string }[];
}) {
  const [rows, setRows] = useState<ReturnItemState[]>(() =>
    (sale.items ?? []).map((item) => ({
      stock_uuid: item.stock_uuid,
      product_name: itemName(item),
      sku: itemSku(item),
      originalQty: parseFloat(String(item.quantity)),
      sellingPrice: parseFloat(String(item.selling_price)),
      discountPerUnit: parseFloat(String(item.discount_per_unit ?? 0)),
      enabled: false,
      returnQty: parseFloat(String(item.quantity)),
      reason: '',
      condition: 'good',
    })),
  );

  const [refundMethod, setRefundMethod] = useState<RefundMethod>('cash');
  const [bankUuid, setBankUuid] = useState('');
  const [notes, setNotes] = useState('');

  const createReturn = useCreateReturn();

  const toggleRow = (i: number) =>
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, enabled: !r.enabled } : r)));

  const updateRow = (i: number, patch: Partial<ReturnItemState>) =>
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  const selectedRows = rows.filter((r) => r.enabled);

  const refundTotal = selectedRows.reduce(
    (sum, r) => sum + r.returnQty * (r.sellingPrice - r.discountPerUnit),
    0,
  );

  async function handleSubmit() {
    if (selectedRows.length === 0) {
      toast.error('Select at least one item to return');
      return;
    }
    for (const r of selectedRows) {
      if (!r.reason.trim()) {
        toast.error(`Enter a return reason for "${r.product_name}"`);
        return;
      }
      if (r.returnQty <= 0 || r.returnQty > r.originalQty) {
        toast.error(`Invalid return quantity for "${r.product_name}"`);
        return;
      }
    }
    if (refundMethod === 'bank' && !bankUuid) {
      toast.error('Select a bank account for the refund');
      return;
    }

    const items: CreateReturnItemPayload[] = selectedRows.map((r) => ({
      stock_uuid: r.stock_uuid,
      quantity: r.returnQty,
      return_reason: r.reason,
      condition_status: r.condition,
    }));

    try {
      await createReturn.mutateAsync({
        saleUuid: sale.uuid,
        payload: {
          refund_method: refundMethod,
          bank_uuid: refundMethod === 'bank' ? bankUuid : null,
          notes: notes || null,
          items,
        },
      });
      onClose();
    } catch { /* toast handled by hook */ }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-background rounded-3xl shadow-2xl border border-border/50 w-full max-w-2xl max-h-[92vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="sticky top-0 bg-background rounded-t-3xl border-b border-border/40 px-6 py-4 flex items-center justify-between z-10">
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-muted-foreground">
              Process Return
            </p>
            <p className="text-lg font-black mt-0.5">{sale.sales_no}</p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl border border-border/50 flex items-center justify-center hover:bg-muted/60 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Step 1 — Select items */}
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">
              Select Items to Return
            </p>
            <div className="space-y-2">
              {rows.map((r, i) => (
                <div
                  key={r.stock_uuid}
                  className={cn(
                    'rounded-2xl border transition-all',
                    r.enabled
                      ? 'border-primary/40 bg-primary/5'
                      : 'border-border/30 bg-muted/20',
                  )}
                >
                  {/* Row header — click to toggle */}
                  <div
                    className="flex items-center gap-3 px-4 py-3 cursor-pointer"
                    onClick={() => toggleRow(i)}
                  >
                    <div
                      className={cn(
                        'w-5 h-5 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors',
                        r.enabled
                          ? 'border-primary bg-primary'
                          : 'border-border/60',
                      )}
                    >
                      {r.enabled && <Check className="w-3 h-3 text-primary-foreground" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate">{r.product_name}</p>
                      {r.sku && <p className="text-[10px] text-muted-foreground">{r.sku}</p>}
                    </div>
                    <div className="text-right shrink-0 text-xs text-muted-foreground">
                      <span>{r.originalQty} {r.originalQty === 1 ? 'unit' : 'units'}</span>
                      <span className="ml-2 font-semibold text-foreground">
                        {fmt(r.sellingPrice - r.discountPerUnit)} ea
                      </span>
                    </div>
                  </div>

                  {/* Expanded details when selected */}
                  {r.enabled && (
                    <div className="px-4 pb-4 space-y-3 border-t border-border/30 pt-3">
                      <div className="grid grid-cols-2 gap-3">
                        {/* Return Qty */}
                        <div>
                          <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1 block">
                            Return Qty (max {r.originalQty})
                          </label>
                          <input
                            type="number"
                            min={0.001}
                            max={r.originalQty}
                            step={0.001}
                            value={r.returnQty}
                            onChange={(e) =>
                              updateRow(i, {
                                returnQty: Math.min(
                                  r.originalQty,
                                  Math.max(0.001, parseFloat(e.target.value) || 0),
                                ),
                              })
                            }
                            className="w-full h-9 px-3 rounded-xl border border-border/50 bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                          />
                        </div>

                        {/* Condition */}
                        <div>
                          <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1 block">
                            Condition
                          </label>
                          <select
                            value={r.condition}
                            onChange={(e) =>
                              updateRow(i, { condition: e.target.value as ReturnCondition })
                            }
                            className="w-full h-9 px-3 rounded-xl border border-border/50 bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                          >
                            <option value="good">Good — back to stock</option>
                            <option value="damaged">Damaged</option>
                            <option value="expired">Expired</option>
                            <option value="defective">Defective</option>
                          </select>
                        </div>
                      </div>

                      {/* Reason */}
                      <div>
                        <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1 block">
                          Reason <span className="text-destructive">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Customer changed mind, Defective unit…"
                          value={r.reason}
                          onChange={(e) => updateRow(i, { reason: e.target.value })}
                          className="w-full h-9 px-3 rounded-xl border border-border/50 bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Step 2 — Refund method */}
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">
              Refund Method
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(['cash', 'bank', 'credit_note'] as RefundMethod[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setRefundMethod(m)}
                  className={cn(
                    'h-10 rounded-xl text-xs font-bold border transition-all capitalize',
                    refundMethod === m
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border/40 text-muted-foreground hover:border-border hover:text-foreground',
                  )}
                >
                  {m === 'credit_note' ? 'Credit Note' : m.charAt(0).toUpperCase() + m.slice(1)}
                </button>
              ))}
            </div>

            {refundMethod === 'bank' && (
              <div className="mt-3">
                <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1 block">
                  Bank Account <span className="text-destructive">*</span>
                </label>
                <select
                  value={bankUuid}
                  onChange={(e) => setBankUuid(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-border/50 bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  <option value="">Select bank…</option>
                  {banks.map((b) => (
                    <option key={b.uuid} value={b.uuid}>{b.bank_name}</option>
                  ))}
                </select>
              </div>
            )}

            {refundMethod === 'credit_note' && (
              <p className="mt-2 text-xs text-muted-foreground bg-muted/30 px-3 py-2 rounded-xl">
                A store credit will be created for the customer — they can use it on a future purchase.
              </p>
            )}
          </div>

          {/* Step 3 — Notes */}
          <div>
            <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1 block">
              Notes (optional)
            </label>
            <input
              type="text"
              placeholder="Internal note about this return…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-border/50 bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          {/* Summary + submit */}
          <div className="rounded-2xl border border-border/40 bg-muted/20 p-4 space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Items selected</span>
              <span className="font-semibold">{selectedRows.length}</span>
            </div>
            <div className="flex justify-between text-base font-black border-t border-border/40 pt-3">
              <span>Refund Amount</span>
              <span className="text-primary">{fmt(refundTotal)}</span>
            </div>

            <button
              onClick={handleSubmit}
              disabled={createReturn.isPending || selectedRows.length === 0}
              className={cn(
                'w-full flex items-center justify-center gap-2 h-11 rounded-2xl font-black text-sm transition-all',
                selectedRows.length > 0
                  ? 'bg-orange-500 hover:bg-orange-600 text-white shadow-lg shadow-orange-500/20'
                  : 'bg-muted text-muted-foreground cursor-not-allowed',
              )}
            >
              {createReturn.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RotateCcw className="w-4 h-4" />
              )}
              Process Return · {fmt(refundTotal)}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// ─── Sale Detail Modal ────────────────────────────────────────────────────────

function SaleDetailModal({
  uuid,
  sale: saleProp,
  onClose,
  onPrint,
}: {
  uuid?: string;
  sale?: Sale | null;
  onClose: () => void;
  onPrint?: (sale: Sale) => void;
}) {
  const { data: fetched, isLoading } = useSaleDetail(uuid ?? null);
  const sale = saleProp ?? fetched;
  const { ctx: pCtx } = usePrintContext();

  const gross = parseFloat(String(sale?.gross_amount ?? 0));
  const disc = parseFloat(String(sale?.total_discount ?? 0));
  const total = parseFloat(String(sale?.total_amount ?? 0));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
        className="bg-background rounded-3xl shadow-2xl border border-border/50 w-full max-w-2xl max-h-[90vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="sticky top-0 bg-background rounded-t-3xl border-b border-border/40 px-6 py-4 flex items-center justify-between z-10">
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-muted-foreground">Sale Detail</p>
            <p className="text-lg font-black mt-0.5">{sale?.sales_no ?? '…'}</p>
          </div>
          <div className="flex items-center gap-2">
            {sale && <StatusBadge status={sale.status} />}
            {sale && onPrint && (
              <button
                onClick={() => onPrint(sale)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border/50 text-xs font-bold hover:bg-muted/60 transition-colors"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            )}
            {sale && !onPrint && (
              <button
                onClick={() => printSaleInvoice(sale, pCtx)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border/50 text-xs font-bold hover:bg-muted/60 transition-colors"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            )}
            <button onClick={onClose} className="w-8 h-8 rounded-xl border border-border/50 flex items-center justify-center hover:bg-muted/60 transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-primary/50" />
          </div>
        ) : !sale ? (
          <div className="py-16 text-center text-muted-foreground">Sale not found</div>
        ) : (
          <div className="p-6 space-y-6">
            {/* Meta */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Customer</p>
                <p className="text-sm font-semibold">{sale.customer?.name ?? 'Walk-in'}</p>
                {sale.customer?.phone && <p className="text-xs text-muted-foreground">{sale.customer.phone}</p>}
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Date & Payment</p>
                <p className="text-sm font-semibold">{new Date(sale.sold_at).toLocaleDateString()}</p>
                {sale.payment_method && (
                  <span className="inline-block px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-widest bg-primary/10 text-primary">
                    {sale.payment_method}
                  </span>
                )}
              </div>
            </div>

            {/* Items */}
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">
                Items ({(sale.items?.length ?? 0) + (sale.nonStockItems?.length ?? 0)})
              </p>
              <div className="space-y-1.5">
                {sale.items?.map((item, i) => (
                  <div key={item.uuid ?? i} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-muted/30 border border-border/30">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate">{itemName(item)}</p>
                      {itemSku(item) && <p className="text-[10px] text-muted-foreground">{itemSku(item)}</p>}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs text-muted-foreground">{item.quantity} × {fmt(item.selling_price)}</p>
                      {item.discount_per_unit > 0 && (
                        <p className="text-[10px] text-emerald-600">-{fmt(item.discount_per_unit)}/unit</p>
                      )}
                      <p className="text-sm font-black">
                        {fmt((item.selling_price - item.discount_per_unit) * item.quantity)}
                      </p>
                    </div>
                  </div>
                ))}
                {sale.nonStockItems?.map((item, i) => (
                  <div
                    key={item.uuid ?? i}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-muted/30 border border-border/30"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {item.unit ? `${item.name} (${item.unit})` : item.name}
                      </p>
                      <p className="text-[10px] text-muted-foreground">Non-stock item</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs text-muted-foreground">
                        {item.quantity} × {fmt(item.selling_price)}
                      </p>
                      {Number(item.discount_per_unit) > 0 && (
                        <p className="text-[10px] text-emerald-600">
                          -{fmt(item.discount_per_unit)}/unit
                        </p>
                      )}
                      <p className="text-sm font-black">
                        {fmt(
                          (Number(item.selling_price) - Number(item.discount_per_unit || 0)) *
                            Number(item.quantity),
                        )}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals */}
            <div className="rounded-2xl border border-border/40 bg-muted/20 p-4 space-y-2">
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">Gross</span><span>{fmt(gross)}</span></div>
              {disc > 0 && <div className="flex justify-between text-sm text-emerald-600"><span>Total Discount</span><span>- {fmt(disc)}</span></div>}
              <div className="flex justify-between text-base font-black border-t border-border/40 pt-2 mt-2">
                <span>Total</span><span>{fmt(total)}</span>
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}

// ─── History Tab ──────────────────────────────────────────────────────────────

function HistoryTab({
  onLoadDraft,
  banks,
}: {
  onLoadDraft: (sale: Sale) => void;
  banks: { uuid: string; bank_name: string }[];
}) {
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [detailUuid, setDetailUuid] = useState<string | null>(null);
  const [returnSale, setReturnSale] = useState<Sale | null>(null);
  const cancelSale = useCancelSale();
  const { ctx: pCtx } = usePrintContext();

  const { data, isLoading } = useSales({
    page,
    limit: 20,
    ...(statusFilter && { status: statusFilter }),
  });
  const sales = data?.sales ?? [];

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex items-center gap-2 flex-wrap">
        {['', 'completed', 'draft', 'partially_returned', 'returned', 'cancelled'].map((s) => (
          <button
            key={s}
            onClick={() => { setStatusFilter(s); setPage(1); }}
            className={cn(
              'px-3 py-1.5 rounded-xl text-xs font-bold border transition-all',
              statusFilter === s
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border/40 text-muted-foreground hover:border-border hover:text-foreground',
            )}
          >
            {s ? s.replace(/_/g, ' ') : 'All'}
          </button>
        ))}
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-primary/50" />
        </div>
      ) : sales.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 rounded-2xl border-2 border-dashed border-border/40">
          <Receipt className="w-10 h-10 text-muted-foreground/25 mb-3" />
          <p className="text-sm text-muted-foreground font-medium">No sales found</p>
        </div>
      ) : (
        <div className="space-y-1.5">
          {sales.map((sale) => {
            const isDraft = sale.status === 'draft';
            const canReturn = ['completed', 'partially_returned'].includes(sale.status);

            return (
              <div
                key={sale.uuid}
                className="flex items-center gap-3 px-4 py-3 rounded-xl border border-border/30 bg-muted/20 hover:bg-muted/40 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold">{sale.sales_no}</p>
                    <StatusBadge status={sale.status} />
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[10px] text-muted-foreground">
                    <span>{new Date(sale.sold_at).toLocaleDateString()}</span>
                    {sale.customer && <span>· {sale.customer.name}</span>}
                    {sale.payment_method && (
                      <span className="capitalize">· {sale.payment_method}</span>
                    )}
                    <span>
                      · {(sale.items?.length ?? 0) + (sale.nonStockItems?.length ?? 0)} items
                    </span>
                    {sale.checkout_status === 'checked_out' ? (
                      <span className="inline-flex items-center gap-0.5 text-emerald-600 font-semibold">
                        <ClipboardCheck className="w-3 h-3" /> Checked out
                      </span>
                    ) : ['completed', 'partially_returned'].includes(sale.status) ? (
                      <span className="inline-flex items-center gap-0.5 text-orange-500 font-semibold">
                        <Timer className="w-3 h-3" /> Pending checkout
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-sm font-black">{fmt(sale.total_amount)}</p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {/* Print invoice */}
                  {['completed', 'partially_returned', 'returned'].includes(sale.status) && (
                    <button
                      onClick={() => printSaleInvoice(sale, pCtx)}
                      className="w-8 h-8 rounded-lg border border-border/40 flex items-center justify-center hover:bg-muted/60 text-muted-foreground hover:text-foreground transition-colors"
                      title="Print invoice"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* View */}
                  <button
                    onClick={() => setDetailUuid(sale.uuid)}
                    className="w-8 h-8 rounded-lg border border-border/40 flex items-center justify-center hover:bg-muted/60 text-muted-foreground hover:text-foreground transition-colors"
                    title="View detail"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>

                  {/* Continue draft */}
                  {isDraft && (
                    <button
                      onClick={() => onLoadDraft(sale)}
                      className="w-8 h-8 rounded-lg border border-amber-300/60 bg-amber-50/50 flex items-center justify-center hover:bg-amber-100 text-amber-600 transition-colors"
                      title="Continue draft"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Return (completed / partially_returned only) */}
                  {canReturn && (
                    <button
                      onClick={() => setReturnSale(sale)}
                      className="w-8 h-8 rounded-lg border border-orange-300/60 bg-orange-50/50 flex items-center justify-center hover:bg-orange-100 text-orange-600 transition-colors"
                      title="Return items"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Cancel (draft only) */}
                  {isDraft && (
                    <button
                      onClick={() => {
                        if (confirm(`Cancel draft ${sale.sales_no}?`))
                          cancelSale.mutate(sale.uuid);
                      }}
                      className="w-8 h-8 rounded-lg border border-border/40 flex items-center justify-center hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                      title="Cancel draft"
                    >
                      <Ban className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          <Pagination page={page} limit={20} total={data?.meta?.total ?? 0} onPage={setPage} />
        </div>
      )}

      {/* Detail modal */}
      <AnimatePresence>
        {detailUuid && (
          <SaleDetailModal uuid={detailUuid} onClose={() => setDetailUuid(null)} onPrint={(s) => printSaleInvoice(s, pCtx)} />
        )}
        {returnSale && (
          <ReturnModal
            sale={returnSale}
            banks={banks}
            onClose={() => setReturnSale(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Sale Complete Modal ──────────────────────────────────────────────────────

function SaleCompleteModal({
  sale,
  printCtx,
  onClose,
}: {
  sale: Sale;
  printCtx: PrintContext;
  onClose: () => void;
}) {
  const checkoutMutation = useCheckoutSale();
  const { activeBranch } = useBusinessStore();

  const total = parseFloat(String(sale.total_amount));
  const discount = parseFloat(String(sale.total_discount ?? 0));
  const itemCount = sale.items?.length ?? 0;

  async function handleCheckout() {
    await checkoutMutation.mutateAsync(sale.uuid);
    onClose();
  }

  async function handleCheckoutAndPrint() {
    printSaleInvoice(sale, printCtx);
    await checkoutMutation.mutateAsync(sale.uuid);
    onClose();
  }

  function handlePrintOnly() {
    printSaleInvoice(sale, printCtx);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        transition={{ type: 'spring', damping: 20, stiffness: 280 }}
        className="bg-background rounded-3xl shadow-2xl border border-border/50 w-full max-w-sm overflow-hidden"
      >
        {/* Success header */}
        <div className="bg-emerald-500/10 px-6 pt-8 pb-6 text-center border-b border-emerald-200/30">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-emerald-500/30">
            <Check className="w-9 h-9 text-white" strokeWidth={3} />
          </div>
          <h2 className="text-xl font-black text-emerald-700 dark:text-emerald-400">Sale Complete!</h2>
          <p className="text-sm text-muted-foreground mt-1">{sale.sales_no}</p>
        </div>

        {/* Summary */}
        <div className="px-6 py-5 space-y-3">
          {/* Customer */}
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Customer</span>
            <span className="font-semibold">{sale.customer?.name ?? 'Walk-in'}</span>
          </div>

          {/* Items */}
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Items</span>
            <span className="font-semibold">{itemCount} item{itemCount !== 1 ? 's' : ''}</span>
          </div>

          {/* Discount */}
          {discount > 0 && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Discount</span>
              <span className="font-semibold text-emerald-600">- {fmt(discount)}</span>
            </div>
          )}

          {/* Total */}
          <div className="flex items-center justify-between border-t border-border/40 pt-3 mt-1">
            <span className="font-bold">Total Paid</span>
            <span className="text-2xl font-black">{fmt(total)}</span>
          </div>

          {/* Payment method */}
          {sale.payment_method && (
            <div className="flex justify-end">
              <span className="px-2.5 py-0.5 rounded-lg bg-primary/10 text-primary text-[10px] font-black uppercase tracking-widest">
                {sale.payment_method}
              </span>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="px-6 pb-6 space-y-2.5">
          {/* Primary: Checkout + Print */}
          <button
            onClick={handleCheckoutAndPrint}
            disabled={checkoutMutation.isPending}
            className="w-full flex items-center justify-center gap-2 h-12 rounded-2xl bg-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-all disabled:opacity-50 shadow-sm"
          >
            {checkoutMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Printer className="w-4 h-4" />
                <ClipboardCheck className="w-4 h-4" />
              </>
            )}
            Checkout &amp; Print Bill
          </button>

          {/* Secondary row */}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handlePrintOnly}
              className="flex items-center justify-center gap-1.5 h-10 rounded-2xl border border-border/50 bg-muted/30 hover:bg-muted/60 text-sm font-bold transition-all"
            >
              <Printer className="w-3.5 h-3.5" /> Print Only
            </button>
            <button
              onClick={handleCheckout}
              disabled={checkoutMutation.isPending}
              className="flex items-center justify-center gap-1.5 h-10 rounded-2xl border border-emerald-300/60 bg-emerald-50/50 hover:bg-emerald-100/70 text-emerald-700 dark:text-emerald-400 text-sm font-bold transition-all disabled:opacity-50"
            >
              {checkoutMutation.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ClipboardCheck className="w-3.5 h-3.5" />
              )}
              Checkout
            </button>
          </div>

          {/* Dismiss */}
          <button
            onClick={onClose}
            className="w-full h-9 rounded-2xl text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-all"
          >
            Done — no print or checkout
          </button>
        </div>
      </motion.div>
    </div>
  );
}

// ─── Checkout Queue Tab ───────────────────────────────────────────────────────

function CheckoutQueueTab() {
  const { data: queue = [], isLoading } = useCheckoutQueue();
  const checkoutMutation = useCheckoutSale();
  const { socket } = useSocket();
  const qc = useQueryClient();
  const { ctx: pCtx } = usePrintContext();
  const [viewSale, setViewSale] = useState<Sale | null>(null);

  // Real-time WebSocket updates
  useEffect(() => {
    if (!socket) return;

    const onNew = () => {
      qc.invalidateQueries({ queryKey: SALE_KEYS.checkoutQueue });
    };
    const onDone = () => {
      qc.invalidateQueries({ queryKey: SALE_KEYS.checkoutQueue });
    };

    socket.on('checkout:new', onNew);
    socket.on('checkout:done', onDone);
    return () => {
      socket.off('checkout:new', onNew);
      socket.off('checkout:done', onDone);
    };
  }, [socket, qc]);

  const minutesAgo = (dateStr: string) => {
    const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
    if (diff < 1) return 'just now';
    if (diff < 60) return `${diff}m ago`;
    return `${Math.floor(diff / 60)}h ${diff % 60}m ago`;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground gap-2">
        <Loader2 className="w-5 h-5 animate-spin" /> Loading queue…
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold">Checkout Queue</h2>
          <p className="text-xs text-muted-foreground">
            {queue.length === 0
              ? 'All bills are checked out'
              : `${queue.length} bill${queue.length > 1 ? 's' : ''} waiting for checkout`}
          </p>
        </div>
        <span className={cn(
          'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold',
          queue.length > 0
            ? 'bg-orange-500/10 text-orange-600 dark:text-orange-400'
            : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
        )}>
          <span className={cn('w-1.5 h-1.5 rounded-full', queue.length > 0 ? 'bg-orange-500 animate-pulse' : 'bg-emerald-500')} />
          {queue.length > 0 ? 'Queue Active' : 'All Clear'}
        </span>
      </div>

      {queue.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center gap-3">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 flex items-center justify-center">
            <ClipboardCheck className="w-8 h-8 text-emerald-500" />
          </div>
          <p className="font-semibold text-foreground">No pending checkouts</p>
          <p className="text-sm text-muted-foreground">New bills will appear here in real-time.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {queue.map((sale) => {
            const items = sale.items ?? [];
            const total = parseFloat(String(sale.total_amount));
            const isBusy = checkoutMutation.isPending;

            return (
              <div
                key={sale.uuid}
                className="rounded-2xl border border-border/50 bg-background/80 overflow-hidden"
              >
                {/* Top bar */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-border/30 bg-muted/20">
                  <div className="flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-primary" />
                    <span className="font-bold text-sm">{sale.sales_no}</span>
                    <span className="text-xs text-muted-foreground">
                      {sale.customer ? sale.customer.name : 'Walk-in'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Timer className="w-3.5 h-3.5" />
                    {minutesAgo(sale.sold_at)}
                  </div>
                </div>

                {/* Items summary */}
                <div className="px-4 py-3 space-y-1">
                  {items.slice(0, 3).map((item, i) => (
                    <div key={i} className="flex justify-between text-xs text-muted-foreground">
                      <span className="truncate max-w-[220px]">{itemName(item)}</span>
                      <span className="tabular-nums">
                        ×{item.quantity} · {fmt(parseFloat(String(item.selling_price)) * parseFloat(String(item.quantity)))}
                      </span>
                    </div>
                  ))}
                  {items.length > 3 && (
                    <p className="text-xs text-muted-foreground">+{items.length - 3} more items</p>
                  )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between px-4 py-3 border-t border-border/30 bg-muted/10">
                  <div>
                    <span className="text-xs text-muted-foreground">Total </span>
                    <span className="font-bold text-base">{fmt(total)}</span>
                    {sale.payment_method && (
                      <span className="ml-2 text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-semibold">
                        {sale.payment_method}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => printSaleInvoice(sale, pCtx)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border/50 text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all"
                    >
                      <Printer className="w-3.5 h-3.5" /> Print
                    </button>
                    <button
                      onClick={() => setViewSale(sale)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border/50 text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all"
                    >
                      <Eye className="w-3.5 h-3.5" /> View
                    </button>
                    <button
                      onClick={() => checkoutMutation.mutate(sale.uuid)}
                      disabled={isBusy}
                      className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ClipboardCheck className="w-3.5 h-3.5" />
                      )}
                      Checkout
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detail modal reuse */}
      {viewSale && (
        <SaleDetailModal
          uuid={viewSale.uuid}
          onClose={() => setViewSale(null)}
          onPrint={(s) => printSaleInvoice(s, pCtx)}
        />
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

/** Name of the browser tab that shows the customer display; one per browser */
const CUSTOMER_DISPLAY_TAB = 'peek_customer_display';
/** That tab, remembered while the app runs (moving between pages keeps it) */
let customerDisplayTab: Window | null = null;

export default function SalesPage() {
  const { activeBranch, activeBusiness } = useBusinessStore();
  const { user } = useAuthStore();
  const { data: banks = [] } = useFinanceBanks();
  const { socket, isConnected: isNotifConnected } = useSocket();

  const [customerDisplayPaused, setCustomerDisplayPaused] = useState(false);
  // Off unless the branch switched it on (Settings > Customer Display)
  const { data: customerDisplayStatus } = useQuery({
    queryKey: ['customer-display-status', activeBranch?.uuid],
    queryFn: () => getCustomerDisplayStatus(activeBranch!.uuid),
    enabled: !!activeBranch?.uuid,
    staleTime: 60_000,
  });
  const customerDisplayOn = customerDisplayStatus?.enabled === true;
  const customerDisplayAutoOpenedRef = useRef(false);

  const { ctx: printCtx } = usePrintContext();

  // ── Post-sale success modal ────────────────────────────────────────────────
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);

  // ── Tabs ───────────────────────────────────────────────────────────────────
  const [tab, setTab] = useState<'billing' | 'history' | 'checkout' | 'quotations'>('billing');

  // ── Customer ───────────────────────────────────────────────────────────────
  const [customer, setCustomer] = useState<Customer | 'walkin' | null>(null);

  // ── Cart ───────────────────────────────────────────────────────────────────
  const [cart, setCart] = useState<AnyCartItem[]>([]);
  const [showNonStockForm, setShowNonStockForm] = useState(false);
  const [nonStockForm, setNonStockForm] = useState({
    name: '',
    unit: '',
    quantity: '1',
    cost_per_unit: '',
    selling_price: '',
    discount_per_unit: '0',
  });

  // ── Draft context (when editing an existing draft) ─────────────────────────
  const [draftUuid, setDraftUuid] = useState<string | null>(null);

  // ── Quotation ──────────────────────────────────────────────────────────────
  const [quotation, setQuotation] = useState<{ uuid: string; no: string } | null>(null); // the bill was made from it
  const [quotationOpen, setQuotationOpen] = useState(false);

  // ── Loyalty redemption ─────────────────────────────────────────────────────
  const [redeemedPoints, setRedeemedPoints] = useState<number>(0);

  // ── Payment ────────────────────────────────────────────────────────────────
  const [payMode, setPayMode] = useState<PayMode | null>(null);
  const [payDetails, setPayDetails] = useState<Record<string, string>>({});

  // ── Mutations ──────────────────────────────────────────────────────────────
  const createSale = useCreateSale();
  const saveDraft = useSaveDraft();
  const completeDraft = useCompleteDraft();

  // ── Computed ───────────────────────────────────────────────────────────────
  const gross = cart.reduce((s, i) => s + i.selling_price * i.quantity, 0);
  const totalDiscount = cart.reduce((s, i) => s + i.discount_per_unit * i.quantity, 0);
  const pointsDiscount = redeemedPoints; // 1 point = 1 currency unit (adjust ratio as needed)
  const total = Math.max(0, gross - totalDiscount - pointsDiscount);

  // Max redeemable points = min(available balance, bill subtotal after item discounts)
  const customerPoints = customer && customer !== 'walkin' ? ((customer as Customer).loyalty?.points_balance ?? 0) : 0;
  const maxRedeemable = Math.min(customerPoints, Math.floor(gross - totalDiscount));

  const customerUuid =
    customer && customer !== 'walkin' ? (customer as Customer).uuid : null;

  // ── Cart operations ────────────────────────────────────────────────────────
  const addItem = useCallback((item: CartItem) => {
    setCart((prev) => {
      const existing = prev.findIndex(
        (c) => 'stock_uuid' in c && c.stock_uuid === item.stock_uuid,
      );
      if (existing >= 0) {
        const next = [...prev];
        const merged = { ...(next[existing] as CartItem) };
        const newQty = merged.quantity + item.quantity;
        if (newQty > merged.available_quantity) {
          toast.error(`Cannot exceed available stock (${merged.available_quantity})`);
          return prev;
        }
        merged.quantity = newQty;
        next[existing] = merged;
        return next;
      }
      return [...prev, item];
    });
  }, []);

  // ── Suggestions ────────────────────────────────────────────────────────────
  // Not for a loaded draft: completing one saves the payment only, not added products
  const suggestions = useSuggestions(cart, activeBranch?.uuid, !draftUuid);
  const { reset: resetSuggestions } = suggestions;

  const addSuggestion = (s: SaleSuggestion) => {
    suggestions.markAdded(s.product_uuid);
    addItem({
      stock_uuid: s.uuid,
      product_uuid: s.product_uuid,
      product_name: s.product.name,
      product_sku: s.product.sku,
      product_unit: s.product.unit,
      selling_price: s.selling_price,
      list_price: Number(s.selling_price),
      min_price: s.min_price,
      purchase_price: s.purchase_price,
      expiry_date: s.expiry_date,
      available_quantity: s.available_quantity,
      quantity: 1,
      discount_per_unit: 0,
      is_installment_enabled: s.product.is_installment_enabled ?? false,
    });
  };

  const addNonStockItem = useCallback((item: Omit<NonStockCartItem, 'kind' | 'temp_id'>) => {
    setCart((prev) => [
      ...prev,
      {
        kind: 'non_stock',
        temp_id: `ns_${Date.now()}_${Math.random().toString(16).slice(2)}`,
        ...item,
      },
    ]);
  }, []);

  const commitNonStockForm = useCallback(() => {
    const name = nonStockForm.name.trim();
    const unit = nonStockForm.unit.trim();
    const quantity = parseFloat(nonStockForm.quantity);
    const cost = parseFloat(nonStockForm.cost_per_unit);
    const price = parseFloat(nonStockForm.selling_price);
    const disc = parseFloat(nonStockForm.discount_per_unit) || 0;

    if (!name) {
      toast.error('Enter a name for the non-stock item');
      return;
    }
    if (!quantity || quantity <= 0) {
      toast.error('Quantity must be positive');
      return;
    }
    if (isNaN(cost) || cost < 0) {
      toast.error('Cost per unit is required');
      return;
    }
    if (!price || price <= 0) {
      toast.error('Selling price must be positive');
      return;
    }
    if (disc < 0 || disc > price) {
      toast.error('Discount cannot exceed selling price');
      return;
    }

    addNonStockItem({
      name,
      unit: unit ? unit : null,
      quantity,
      cost_per_unit: cost,
      selling_price: price,
      discount_per_unit: disc,
    });

    setNonStockForm({
      name: '',
      unit: '',
      quantity: '1',
      cost_per_unit: '',
      selling_price: '',
      discount_per_unit: '0',
    });
    setShowNonStockForm(false);
  }, [addNonStockItem, nonStockForm]);

  const removeItem = useCallback((idx: number) => {
    setCart((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const changeQty = useCallback((idx: number, qty: number) => {
    setCart((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], quantity: qty };
      return next;
    });
  }, []);

  const editItem = useCallback((idx: number, patch: Partial<AnyCartItem>) => {
    setCart((prev) => {
      const next = [...prev];
      next[idx] = { ...(next[idx] as AnyCartItem), ...(patch as AnyCartItem) } as AnyCartItem;
      return next;
    });
  }, []);

  const clearBill = useCallback(() => {
    setCart([]);
    setCustomer(null);
    setPayMode(null);
    setPayDetails({});
    setDraftUuid(null);
    setQuotation(null);
    setRedeemedPoints(0);
    resetSuggestions();
  }, [resetSuggestions]);

  /**
   * Opens the customer display in its own tab, or reuses that tab if it is already open, so
   * going back to POS never opens a second one. `manual`: the button was clicked, so bring the
   * tab forward with a fresh link; otherwise an open tab is left alone unless its access is
   * about to run out.
   */
  const openCustomerDisplay = useCallback(async (manual = false) => {
    const branchUuid =
      activeBranch?.uuid || (typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null);
    if (!branchUuid) {
      if (manual) toast.error('Branch is required to open customer display');
      return;
    }

    // The remembered tab; after a page reload, look it up by name (this gives the open tab
    // without reloading it, or a new empty one)
    let w = customerDisplayTab && !customerDisplayTab.closed ? customerDisplayTab : null;
    const lookedUp = !w;
    if (!w) w = window.open('', CUSTOMER_DISPLAY_TAB);
    if (!w) {
      if (manual) toast.error('The browser blocked the customer display: allow pop-ups for this site');
      return;
    }
    customerDisplayTab = w;

    let showing = false;
    let expiresAt = 0;
    try {
      showing = w.location.pathname.startsWith('/customer-display');
      const token = new URL(w.location.href).searchParams.get('token') || '';
      const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      expiresAt = Number(payload.exp) * 1000 || 0;
    } catch {
      // empty new tab, or a link without a readable token
    }
    if (showing && !manual && expiresAt - Date.now() > 60 * 60 * 1000) {
      if (lookedUp) window.focus(); // keep the cashier on the billing screen
      return; // open and still valid: leave it as it is
    }

    try {
      const { customer_display_url } = await pairCustomerDisplay(branchUuid);
      w.location.href = customer_display_url;
      if (manual) w.focus();
    } catch (e: unknown) {
      if (!showing) {
        w.close();
        customerDisplayTab = null;
      }
      const err = e as { response?: { data?: { message?: string } }; message?: string };
      if (manual) toast.error(err.response?.data?.message || err.message || 'Failed to open customer display');
    }
  }, [activeBranch?.uuid]);

  // When POS loads: open the customer display, or reuse the one already open
  useEffect(() => {
    if (customerDisplayAutoOpenedRef.current) return;
    if (!activeBranch?.uuid || !customerDisplayOn) return;
    customerDisplayAutoOpenedRef.current = true;
    openCustomerDisplay(false);
  }, [activeBranch?.uuid, customerDisplayOn, openCustomerDisplay]);

  // POS → customer display sync (never blocks billing)
  useEffect(() => {
    if (!socket || !customerDisplayOn) return;
    if (customerDisplayPaused) return;

    const t = window.setTimeout(() => {
      try {
        const items = cart.map((i) => {
          const name = 'product_name' in i ? i.product_name : (i as NonStockCartItem).name;
          const unit_price = Number(i.selling_price ?? 0);
          const discount_per_unit = Number(i.discount_per_unit ?? 0);
          const qty = Number(i.quantity ?? 0);
          const line_total = Math.max(0, (unit_price - discount_per_unit) * qty);
          return { name, qty, unit_price, discount_per_unit, line_total };
        });

        socket.emit('pos:customer_view:update', {
          branch_id: activeBranch?.uuid || null,
          items,
          totals: { gross, discount: totalDiscount + pointsDiscount, total },
          meta: { updated_at: new Date().toISOString() },
        });
      } catch {
        // never throw
      }
    }, 150);

    return () => window.clearTimeout(t);
  }, [socket, cart, gross, totalDiscount, pointsDiscount, total, customerDisplayPaused, customerDisplayOn]);

  // If paused, optionally clear the customer view once.
  useEffect(() => {
    if (!socket) return;
    if (!customerDisplayPaused) return;
    try {
      socket.emit('pos:customer_view:update', {
        branch_id: activeBranch?.uuid || null,
        items: [],
        totals: { gross: 0, discount: 0, total: 0 },
        meta: { updated_at: new Date().toISOString() },
      });
    } catch {
      // never throw
    }
  }, [socket, customerDisplayPaused, activeBranch?.uuid]);

  // ── Load draft ─────────────────────────────────────────────────────────────
  const loadDraft = useCallback((sale: Sale) => {
    setDraftUuid(sale.uuid);
    setQuotation(null);
    const stock = (sale.items ?? []).map((item) => ({
      stock_uuid: item.stock_uuid,
      product_uuid: item.product_uuid ?? '',
      product_name: itemName(item),
      product_sku: itemSku(item),
      product_unit: item.product?.unit ?? item.stock?.product?.unit,
      selling_price: parseFloat(String(item.selling_price)),
      min_price: 0,
      purchase_price: 0,
      expiry_date: null,
      available_quantity: 9999,
      quantity: parseFloat(String(item.quantity)),
      discount_per_unit: parseFloat(String(item.discount_per_unit ?? 0)),
    })) as CartItem[];
    const nonStock = (sale.nonStockItems ?? []).map((nsi) => ({
      kind: 'non_stock' as const,
      temp_id: `ns_${nsi.uuid}`,
      name: nsi.name,
      unit: nsi.unit ?? null,
      quantity: parseFloat(String(nsi.quantity)),
      cost_per_unit: parseFloat(String(nsi.cost_per_unit)),
      selling_price: parseFloat(String(nsi.selling_price)),
      discount_per_unit: parseFloat(String(nsi.discount_per_unit ?? 0)),
    })) as NonStockCartItem[];
    setCart([...stock, ...nonStock]);
    if (sale.customer) setCustomer(sale.customer as Customer);
    setTab('billing');
    toast.info(`Draft ${sale.sales_no} loaded`);
  }, []);

  // ── Make a bill from a quotation: same items at the quoted prices ───────────
  const loadQuotation = useCallback((q: Quotation) => {
    clearBill();
    const items = q.items ?? [];
    setCart(
      items.map((i): AnyCartItem => {
        const line = {
          quantity: Number(i.quantity),
          selling_price: Number(i.selling_price),
          discount_per_unit: Number(i.discount_per_unit),
        };
        return i.stock_uuid
          ? {
              ...line,
              stock_uuid: i.stock_uuid,
              product_uuid: i.product_uuid ?? '',
              product_name: i.name,
              product_sku: i.sku,
              product_unit: i.unit,
              list_price: Number(i.stock?.selling_price ?? i.selling_price),
              min_price: Number(i.stock?.min_price ?? 0),
              purchase_price: Number(i.stock?.purchase_price ?? 0),
              expiry_date: i.stock?.expiry_date ?? null,
              available_quantity: Number(i.stock?.available_quantity ?? 0),
            }
          : { ...line, kind: 'non_stock', temp_id: `ns_${i.uuid}`, name: i.name, unit: i.unit, cost_per_unit: Number(i.cost_per_unit ?? 0) };
      }),
    );
    setCustomer((q.customer as Customer) ?? 'walkin');
    setQuotation({ uuid: q.uuid, no: q.quotation_no });
    setTab('billing');
    const short = items.filter((i) => i.stock_uuid && Number(i.stock?.available_quantity ?? 0) < Number(i.quantity));
    if (short.length) toast.warning(`Not enough in stock: ${short.map((i) => i.name).join(', ')}`);
    else toast.info(`${q.quotation_no} is on the bill`);
  }, [clearBill]);

  // ── Validation ─────────────────────────────────────────────────────────────
  function validate(): boolean {
    if (cart.length === 0) { toast.error('Add at least one item'); return false; }
    if (!payMode) { toast.error('Select a payment method'); return false; }
    if (payMode === 'credit') {
      if (!customerUuid) { toast.error('Select a customer for credit sales'); return false; }
      if (!payDetails.due_date) { toast.error('Enter a due date for credit'); return false; }
      const paidNow = Number(payDetails.paid_now) || 0;
      if (paidNow >= total) { toast.error('The amount paid now covers the whole bill: choose Cash or Bank'); return false; }
      if (paidNow > 0 && payDetails.paid_now_method === 'bank' && !payDetails.bank_uuid) { toast.error('Select the bank account for the amount paid now'); return false; }
    }
    if (payMode === 'bank' && !payDetails.bank_uuid) { toast.error('Select a bank account'); return false; }
    if (payMode === 'cheque') {
      if (!payDetails.cheque_no) { toast.error('Enter cheque number'); return false; }
      if (!payDetails.bank_uuid) { toast.error('Select a bank for the cheque'); return false; }
    }
    return true;
  }

  function buildItems() {
    return cart
      .filter((c): c is CartItem => 'stock_uuid' in c)
      .map((c) => {
      const base = {
        stock_uuid: c.stock_uuid,
        product_uuid: c.product_uuid || undefined,
        quantity: c.quantity,
        discount_per_unit: c.discount_per_unit,
      };

      if (c.use_installment && c.installment) {
        // For installment items: selling_price on the bill = down_payment (cash collected now)
        return {
          ...base,
          selling_price: c.installment.down_payment,
          use_installment: true,
          installment: {
            plan_uuid: c.installment.plan_uuid || null,
            full_selling_price: c.installment.full_selling_price,
            down_payment: c.installment.down_payment,
            period_months: c.installment.period_months,
            interest_rate: c.installment.interest_rate,
            monthly_payment: c.installment.monthly_payment,
          },
        };
      }

      return { ...base, selling_price: c.selling_price };
    });
  }

  function buildNonStockItems() {
    return cart
      .filter((c): c is NonStockCartItem => (c as NonStockCartItem).kind === 'non_stock')
      .map((c) => ({
        name: c.name,
        unit: c.unit ?? null,
        quantity: c.quantity,
        cost_per_unit: c.cost_per_unit,
        selling_price: c.selling_price,
        discount_per_unit: c.discount_per_unit,
      }));
  }

  // ── Complete sale ──────────────────────────────────────────────────────────
  async function handleComplete() {
    if (!validate()) return;

    const paymentPayload = {
      payment_method: payMode!,
      bank_uuid: payDetails.bank_uuid || null,
      due_date: payDetails.due_date || null,
      cheque_no: payDetails.cheque_no || null,
      issued_date: payDetails.issued_date || null,
      cheque_due_date: payDetails.cheque_due_date || null,
      ...(payMode === 'credit' && Number(payDetails.paid_now) > 0
        ? { paid_now: Number(payDetails.paid_now), paid_now_method: (payDetails.paid_now_method || 'cash') as 'cash' | 'bank' }
        : {}),
    };

    try {
      let sale: Sale;
      if (draftUuid) {
        sale = await completeDraft.mutateAsync({ uuid: draftUuid, payload: paymentPayload });
      } else {
        sale = await createSale.mutateAsync({
          customer_uuid: customerUuid,
          items: buildItems(),
          non_stock_items: buildNonStockItems(),
          redeemed_points: redeemedPoints > 0 ? redeemedPoints : undefined,
          quotation_uuid: quotation?.uuid,
          ...paymentPayload,
        });
      }
      if (sale && !draftUuid) suggestions.report(sale);
      clearBill();
      // Show the post-sale modal with checkout + print options
      if (sale) setCompletedSale(sale);
    } catch { /* toast handled by hook */ }
  }

  // ── Save draft ─────────────────────────────────────────────────────────────
  async function handleSaveDraft() {
    if (cart.length === 0) { toast.error('Add at least one item'); return; }
    try {
      await saveDraft.mutateAsync({
        customer_uuid: customerUuid,
        items: buildItems(),
        non_stock_items: buildNonStockItems(),
      });
      clearBill();
    } catch { /* toast handled by hook */ }
  }

  const isBusy = createSale.isPending || saveDraft.isPending || completeDraft.isPending;

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      {/* ── Top bar ──────────────────────────────────────────────────────────── */}
      <div className="shrink-0 bg-background border-b border-border px-4 md:px-6 py-3 flex items-center justify-between gap-4 z-30">
        <div>
          <h1 className="text-xl font-black tracking-tight">Sales Billing</h1>
          <p className="text-xs text-muted-foreground mt-0.5">POS · {activeBranch?.name ?? 'Main Branch'}</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-border/50 p-1">
          {[
            { key: 'billing', label: 'Billing', icon: ShoppingCart },
            { key: 'checkout', label: 'Checkout', icon: ClipboardCheck },
            { key: 'quotations', label: 'Quotations', icon: FileText },
            { key: 'history', label: 'History', icon: History },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key as typeof tab)}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all',
                tab === key ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="w-3.5 h-3.5" />{label}
            </button>
          ))}
          </div>

          {customerDisplayOn && (
          <div className="flex items-center gap-1.5 rounded-xl border border-border/50 p-1">
            <button
              type="button"
              onClick={() => openCustomerDisplay(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-all"
              title="Open customer display"
            >
              <Eye className="w-3.5 h-3.5" />
              Customer Display
            </button>
            <button
              type="button"
              onClick={() => setCustomerDisplayPaused((v) => !v)}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all',
                customerDisplayPaused
                  ? 'bg-red-500/10 text-red-600 hover:bg-red-500/15'
                  : 'bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15',
              )}
              title={customerDisplayPaused ? 'Resume bill preview' : 'Pause bill preview'}
            >
              {customerDisplayPaused ? <Ban className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {customerDisplayPaused ? 'Paused' : 'Live'}
            </button>
            <span className={cn(
              'hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest',
              isNotifConnected ? 'bg-emerald-500/10 text-emerald-700' : 'bg-muted text-muted-foreground',
            )}>
              {isNotifConnected ? 'Socket ok' : 'Socket offline'}
            </span>
          </div>
          )}
        </div>
      </div>

      {/* ── Main content area ─────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-hidden">
        <AnimatePresence mode="wait">
          {tab === 'billing' ? (
            <motion.div
              key="billing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="h-full flex"
              style={{ height: 'calc(100vh - 57px)' }}
            >
              {/* ══ LEFT PANEL: Customer → Product → Cart ═══════════════════════ */}
              <div className="flex-1 flex flex-col overflow-hidden border-r border-border">

                {/* ── Step 1: Customer ──────────────────────────────────────────── */}
                <div className="shrink-0 border-b border-border bg-blue-50/40 dark:bg-blue-950/20 px-4 py-3">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">1</span>
                    <span className="text-[11px] font-black uppercase tracking-widest text-blue-700 dark:text-blue-400">
                      Customer {!customer || customer === 'walkin' ? <span className="font-normal text-blue-500/70 normal-case tracking-normal">— optional</span> : ''}
                    </span>
                    {quotation && (
                      <span className="ml-auto flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold">
                        <FileText className="w-3 h-3" /> {quotation.no}
                        <button onClick={clearBill} aria-label="Remove the quotation from the bill" className="ml-1 font-black">✕</button>
                      </span>
                    )}
                    {draftUuid && (
                      <span className="ml-auto flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 border border-amber-300/60 text-amber-700 dark:text-amber-400 text-[10px] font-bold">
                        <Clock className="w-3 h-3" /> Draft
                        <button onClick={clearBill} className="ml-1 hover:text-amber-900 font-black">✕</button>
                      </span>
                    )}
                  </div>
                  <CustomerBar
                    selected={customer}
                    onSelect={(c) => { setCustomer(c); setRedeemedPoints(0); }}
                    onClear={() => { setCustomer(null); setRedeemedPoints(0); }}
                  />
                </div>

                {/* ── Step 2: Product search ────────────────────────────────────── */}
                <div className="shrink-0 border-b border-border bg-violet-50/40 dark:bg-violet-950/20 px-4 py-3">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-5 h-5 rounded-full bg-violet-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">2</span>
                    <span className="text-[11px] font-black uppercase tracking-widest text-violet-700 dark:text-violet-400">Add Item</span>
                    <span className="text-[10px] text-muted-foreground">— scan barcode, SKU or name</span>
                    <button
                      type="button"
                      onClick={() => setShowNonStockForm((v) => !v)}
                      className={cn(
                        "ml-auto inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-black uppercase tracking-widest transition-colors",
                        showNonStockForm
                          ? "bg-primary/10 text-primary border-primary/25"
                          : "bg-background text-muted-foreground border-border/60 hover:text-foreground hover:bg-muted/30"
                      )}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Non-stock item
                    </button>
                  </div>
                  <ProductInput branchId={activeBranch?.uuid} cart={cart} onAdd={addItem} />
                  <SuggestionBox items={suggestions.items} cart={cart} onAdd={addSuggestion} onRemove={(s) => suggestions.remove(s.product_uuid)} />
                  <AnimatePresence initial={false}>
                    {showNonStockForm && (
                      <motion.div
                        initial={{ opacity: 0, y: -6, height: 0 }}
                        animate={{ opacity: 1, y: 0, height: "auto" }}
                        exit={{ opacity: 0, y: -6, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="mt-3 overflow-hidden rounded-xl border border-primary/15 bg-background/70 p-3"
                      >
                        <div className="flex items-start justify-between gap-3 mb-3">
                          <div className="min-w-0">
                            <p className="text-xs font-black tracking-tight text-foreground">
                              Add non-stock item
                            </p>
                            <p className="text-[10px] text-muted-foreground mt-0.5">
                              For items not in your inventory/product list.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowNonStockForm(false)}
                            className="shrink-0 rounded-lg px-2 py-1 text-[10px] font-black text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                          >
                            Close
                          </button>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                          <div className="col-span-2 md:col-span-2">
                            <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/80 block mb-1">
                              Name
                            </label>
                            <input
                              value={nonStockForm.name}
                              onChange={(e) => setNonStockForm((p) => ({ ...p, name: e.target.value }))}
                              className="w-full h-9 rounded-lg border border-border/60 bg-background px-3 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/20"
                              placeholder="e.g. Custom service / Special item"
                            />
                          </div>
                          <div className="col-span-1 md:col-span-1">
                            <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/80 block mb-1">
                              Unit
                            </label>
                            <input
                              value={nonStockForm.unit}
                              onChange={(e) => setNonStockForm((p) => ({ ...p, unit: e.target.value }))}
                              className="w-full h-9 rounded-lg border border-border/60 bg-background px-3 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/20"
                              placeholder="pcs"
                            />
                          </div>
                          <div className="col-span-1 md:col-span-1">
                            <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/80 block mb-1">
                              Qty
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.001"
                              value={nonStockForm.quantity}
                              onChange={(e) => setNonStockForm((p) => ({ ...p, quantity: e.target.value }))}
                              className="w-full h-9 rounded-lg border border-border/60 bg-background px-3 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/20"
                            />
                          </div>
                          <div className="col-span-1 md:col-span-1">
                            <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/80 block mb-1">
                              Cost/Unit
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={nonStockForm.cost_per_unit}
                              onChange={(e) => setNonStockForm((p) => ({ ...p, cost_per_unit: e.target.value }))}
                              className="w-full h-9 rounded-lg border border-border/60 bg-background px-3 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/20"
                              placeholder="0.00"
                            />
                          </div>
                          <div className="col-span-1 md:col-span-1">
                            <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/80 block mb-1">
                              Discount/Unit
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={nonStockForm.discount_per_unit}
                              onChange={(e) => setNonStockForm((p) => ({ ...p, discount_per_unit: e.target.value }))}
                              className="w-full h-9 rounded-lg border border-border/60 bg-background px-3 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/20"
                              placeholder="0.00"
                            />
                          </div>
                          <div className="col-span-1 md:col-span-1">
                            <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/80 block mb-1">
                              Selling Price
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={nonStockForm.selling_price}
                              onChange={(e) => setNonStockForm((p) => ({ ...p, selling_price: e.target.value }))}
                              className="w-full h-9 rounded-lg border border-border/60 bg-background px-3 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/20"
                              placeholder="0.00"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-3">
                          <p className="text-[10px] text-muted-foreground">
                            Line total:{" "}
                            <span className="font-black text-foreground tabular-nums">
                              {fmt(
                                (parseFloat(nonStockForm.selling_price || "0") -
                                  (parseFloat(nonStockForm.discount_per_unit || "0") || 0)) *
                                  (parseFloat(nonStockForm.quantity || "0") || 0)
                              )}
                            </span>
                          </p>
                          <button
                            type="button"
                            onClick={commitNonStockForm}
                            className="inline-flex items-center gap-2 rounded-lg bg-foreground text-background px-3 py-2 text-xs font-black hover:bg-foreground/90 transition-colors"
                          >
                            <Plus className="w-4 h-4" />
                            Add to Bill
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* ── Step 3: Cart ──────────────────────────────────────────────── */}
                <div className="flex-1 flex flex-col overflow-hidden bg-background">
                  {/* Cart header */}
                  <div className="shrink-0 flex items-center justify-between px-4 py-2.5 border-b border-border bg-orange-50/40 dark:bg-orange-950/20">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-orange-500 text-white text-[10px] font-black flex items-center justify-center shrink-0">3</span>
                      <span className="text-[11px] font-black uppercase tracking-widest text-orange-700 dark:text-orange-400">Bill Items</span>
                      {cart.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-orange-500 text-white text-[10px] font-black">
                          {cart.length}
                        </span>
                      )}
                    </div>
                    {cart.length > 0 && (
                      <button
                        onClick={() => { setCart([]); setQuotation(null); resetSuggestions(); }}
                        className="flex items-center gap-1 text-[10px] text-muted-foreground/60 hover:text-destructive transition-colors"
                      >
                        <Trash2 className="w-3 h-3" /> Clear
                      </button>
                    )}
                  </div>

                  {/* Cart items — scrollable */}
                  <div className="flex-1 overflow-y-auto">
                    {cart.length === 0 ? (
                      <div className="flex flex-col items-center justify-center h-full text-center gap-3 py-12 text-muted-foreground/40">
                        <ShoppingCart className="w-12 h-12" />
                        <p className="text-sm font-semibold">Cart is empty</p>
                        <p className="text-xs">Search for a product above to add it</p>
                      </div>
                    ) : (
                      <CartList cart={cart} onRemove={removeItem} onQtyChange={changeQty} onEditItem={editItem} />
                    )}
                  </div>
                </div>
              </div>

              {/* ══ RIGHT PANEL: Summary + Payment + Actions ════════════════════ */}
              <div className="w-[340px] xl:w-[380px] shrink-0 flex flex-col overflow-hidden bg-muted/30 dark:bg-muted/10">

                {/* Order summary */}
                <div className="shrink-0 border-b border-border px-4 py-3 bg-background/80">
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">Order Summary</p>

                  {cart.length === 0 ? (
                    <p className="text-xs text-muted-foreground/50 text-center py-3">No items yet</p>
                  ) : (
                    <div className="space-y-1 max-h-44 overflow-y-auto pr-1 mb-3">
                      {cart.map((item, idx) => (
                        <div key={idx} className="flex items-start justify-between text-xs gap-2 py-0.5">
                          <span className="text-muted-foreground truncate flex-1 leading-tight">
                            {'stock_uuid' in item ? item.product_name : item.name}
                          </span>
                          <div className="text-right shrink-0">
                            <div className="tabular-nums text-muted-foreground/70">{item.quantity} × {fmt(item.selling_price - item.discount_per_unit)}</div>
                            <div className="font-black tabular-nums">{fmt((item.selling_price - item.discount_per_unit) * item.quantity)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="border-t border-border pt-2.5 space-y-1.5">
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>Subtotal</span><span className="tabular-nums">{fmt(gross)}</span>
                    </div>
                    {totalDiscount > 0 && (
                      <div className="flex justify-between text-xs text-emerald-600 font-medium">
                        <span>Item Discounts</span><span className="tabular-nums">− {fmt(totalDiscount)}</span>
                      </div>
                    )}
                    {pointsDiscount > 0 && (
                      <div className="flex justify-between text-xs text-primary font-medium">
                        <span className="flex items-center gap-1"><Gift className="w-3 h-3" /> Points Redemption</span>
                        <span className="tabular-nums">− {fmt(pointsDiscount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center pt-2 border-t border-border">
                      <span className="text-sm font-black">Total Payable</span>
                      <span className="text-xl font-black text-primary tabular-nums">{fmt(total)}</span>
                    </div>
                  </div>

                  {/* Loyalty Redemption */}
                  {customerPoints > 0 && (
                    <div className="mt-2 pt-2 border-t border-border/60">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-1.5">
                          <Gift className="w-3.5 h-3.5 text-primary" />
                          <span className="text-[11px] font-bold text-foreground">Loyalty Points</span>
                        </div>
                        <span className="text-[10px] text-muted-foreground">
                          {customerPoints.toLocaleString()} pts available
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={maxRedeemable}
                          step={1}
                          value={redeemedPoints || ''}
                          onChange={(e) => {
                            const v = Math.min(Math.max(0, parseInt(e.target.value) || 0), maxRedeemable);
                            setRedeemedPoints(v);
                          }}
                          placeholder={`0 – ${maxRedeemable} pts`}
                          className="flex-1 h-8 rounded-lg border border-border bg-background px-2.5 text-sm tabular-nums focus:outline-none focus:ring-1 focus:ring-primary/50"
                        />
                        <button
                          onClick={() => setRedeemedPoints(maxRedeemable)}
                          className="h-8 px-3 rounded-lg border border-primary/40 bg-primary/5 text-primary text-[11px] font-bold hover:bg-primary/10 transition-colors whitespace-nowrap"
                        >
                          Use Max
                        </button>
                        {redeemedPoints > 0 && (
                          <button
                            onClick={() => setRedeemedPoints(0)}
                            className="h-8 w-8 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:text-destructive hover:border-destructive/40 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      {redeemedPoints > 0 && (
                        <p className="text-[10px] text-primary mt-1">
                          Redeeming {redeemedPoints.toLocaleString()} pts = − {fmt(pointsDiscount)} off
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Step 4: Payment — takes flex remaining space up to content */}
                <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">4</span>
                    <span className="text-[11px] font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-400">Payment</span>
                  </div>
                  <PaymentPanel
                    mode={payMode}
                    onMode={setPayMode}
                    details={payDetails}
                    onDetail={(k, v) => setPayDetails((d) => ({ ...d, [k]: v }))}
                    customer={customer}
                    banks={banks}
                    total={total}
                  />
                </div>

                {/* Action buttons — pinned to bottom */}
                <div className="shrink-0 px-4 py-4 border-t border-border bg-background/60 space-y-2">
                  <button
                    onClick={handleComplete}
                    disabled={isBusy || cart.length === 0 || !payMode}
                    className={cn(
                      'w-full flex items-center justify-center gap-2 h-12 rounded-2xl font-black text-sm transition-all',
                      cart.length > 0 && payMode
                        ? 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/20 active:scale-[0.98]'
                        : 'bg-muted text-muted-foreground cursor-not-allowed opacity-60',
                    )}
                  >
                    {isBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Zap className="w-4 h-4" />
                    )}
                    {draftUuid ? 'Complete Draft' : 'Complete Sale'}
                    {total > 0 && <span className="text-[11px] opacity-70 font-normal ml-1 tabular-nums">{fmt(total)}</span>}
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setQuotationOpen(true)}
                    disabled={isBusy || cart.length === 0}
                    className="w-full flex items-center justify-center gap-2 h-9 rounded-xl border border-border bg-background hover:bg-muted/60 text-sm font-semibold text-muted-foreground hover:text-foreground transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <FileText className="w-3.5 h-3.5" /> Quotation
                  </button>
                  <button
                    onClick={handleSaveDraft}
                    disabled={isBusy || cart.length === 0}
                    className="w-full flex items-center justify-center gap-2 h-9 rounded-xl border border-border bg-background hover:bg-muted/60 text-sm font-semibold text-muted-foreground hover:text-foreground transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Save className="w-3.5 h-3.5" /> Save as Draft
                  </button>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : tab === 'checkout' ? (
            <motion.div key="checkout" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="overflow-y-auto p-4 md:p-6"
              style={{ height: 'calc(100vh - 57px)' }}
            >
              <CheckoutQueueTab />
            </motion.div>
          ) : tab === 'quotations' ? (
            <motion.div key="quotations" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="overflow-y-auto p-4 md:p-6"
              style={{ height: 'calc(100vh - 57px)' }}
            >
              <QuotationsTab onMakeBill={loadQuotation} />
            </motion.div>
          ) : (
            <motion.div key="history" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="overflow-y-auto p-4 md:p-6"
              style={{ height: 'calc(100vh - 57px)' }}
            >
              <div className="max-w-4xl mx-auto">
                <HistoryTab onLoadDraft={loadDraft} banks={banks} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {quotationOpen && (
        <QuotationDialog
          cart={cart}
          customer={customer && customer !== 'walkin' ? customer : null}
          total={fmt(gross - totalDiscount)}
          onClose={() => setQuotationOpen(false)}
          onSaved={() => { setQuotationOpen(false); clearBill(); }}
        />
      )}

      {/* ── Post-sale complete modal ────────────────────────────────────────── */}
      <AnimatePresence>
        {completedSale && (
          <SaleCompleteModal
            sale={completedSale}
            printCtx={printCtx}
            onClose={() => setCompletedSale(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
