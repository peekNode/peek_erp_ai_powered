'use client';

import { Pagination } from '@/components/ui/Pagination';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useState, useCallback, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageContainer } from '@/components/ui/PageContainer';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
// DataTable replaced by custom table in HistoryTab
import { SkeletonTable } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { encodePriceCode, decodePriceCode } from '@/utils/priceCode';
import { productService } from '@/services/product.service';
import { supplierService } from '@/services/supplier.service';
import { purchaseService } from '@/services/purchase.service';
import { Product } from '@/types/inventory.types';
import { Supplier } from '@/types/crm.types';
import { Purchase, PaymentMode } from '@/types/purchase.types';
import { BankAccount, Cheque } from '@/types/finance.types';
import { SupplierForm } from '@/modules/crm/components/SupplierForm';
import {
  usePurchases,
  usePurchaseDetail,
  useReceivePurchase,
  useCancelPurchase,
  useFinanceBanks,
  useChequesForDate,
} from '@/hooks/usePurchases';
import { useCreateSupplier } from '@/hooks/useCRM';
import {
  Truck, Package, Search, Plus, Minus, X, Loader2,
  CheckCircle2, ShoppingBag, DollarSign, CreditCard,
  Landmark, FileCheck, AlertCircle, RefreshCcw,
  List, PlusCircle, Calendar, ChevronRight, ChevronLeft,
  History, Banknote, Receipt, Building2, Clock, XCircle,
  Pencil, ShieldCheck, CalendarDays, KeyRound, Copy, Info,
} from 'lucide-react';

// ─── Types ──────────────────────────────────────────────────────────────────

interface InstallmentPlanForm {
  down_payment: string;
  period_months: string;
  interest_rate: string;
  monthly_payment: string;
  total_payable: string;
}

interface CartItem {
  product: Product;
  quantity: number;
  purchase_price: number;
  price_code: string;
  selling_price: number;
  min_price: number;
  last_price: number;
  discount_per_item: number;
  expiry_date: string;
  installment_plan?: {
    down_payment: number;
    period_months: number;
    interest_rate: number;
    monthly_payment: number;
  } | null;
}

interface PaymentDetails {
  // Cash
  cash_reason?: string;
  // Credit
  due_date?: string;
  /** part of a credit bill paid to the supplier now */
  paid_now?: string;
  paid_now_method?: 'cash' | 'bank';
  paid_now_bank_uuid?: string;
  // Cheque
  cheque_no?: string;
  cheque_bank_uuid?: string;
  cheque_issued_date?: string;
  cheque_due_date?: string;
  cheque_reason?: string;
  // Bank transfer
  bank_uuid?: string;
  bank_reason?: string;
}

type WizardStep = 1 | 2 | 3 | 4;
type Tab = 'new' | 'history';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt(n: number) {
  return n.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDate(d?: string | null) {
  if (!d) return '—';
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? '—' : dt.toLocaleDateString();
}

function today() {
  return new Date().toISOString().split('T')[0];
}

// ─── Step indicator ───────────────────────────────────────────────────────────

const STEPS = [
  { n: 1, label: 'Supplier', icon: Truck },
  { n: 2, label: 'Items', icon: Package },
  { n: 3, label: 'Payment', icon: CreditCard },
  { n: 4, label: 'Review', icon: FileCheck },
];

function StepBar({ step }: { step: WizardStep }) {
  return (
    <div className="flex items-center gap-0 mb-8">
      {STEPS.map((s, i) => {
        const done = step > s.n;
        const active = step === s.n;
        return (
          <div key={s.n} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center gap-1.5">
              <div
                className={cn(
                  'w-9 h-9 rounded-full flex items-center justify-center border-2 transition-all',
                  done
                    ? 'bg-primary border-primary text-primary-foreground'
                    : active
                      ? 'border-primary text-primary bg-primary/10'
                      : 'border-border text-muted-foreground bg-muted/30',
                )}
              >
                {done ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <s.icon className="w-4 h-4" />
                )}
              </div>
              <span
                className={cn(
                  'text-[9px] font-black uppercase tracking-widest',
                  active ? 'text-primary' : done ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {s.label}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div
                className={cn(
                  'flex-1 h-0.5 mx-2 rounded-full transition-all mb-4',
                  done ? 'bg-primary' : 'bg-border',
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Step 1: Supplier ─────────────────────────────────────────────────────────

function SupplierStep({
  supplier,
  onSelect,
}: {
  supplier: Supplier | null;
  onSelect: (s: Supplier | null) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Supplier[]>([]);
  const [searching, setSearching] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const createSupplier = useCreateSupplier();

  const search = useCallback((v: string) => {
    setQuery(v);
    clearTimeout(debounce.current);
    if (!v.trim()) { setResults([]); return; }
    debounce.current = setTimeout(async () => {
      setSearching(true);
      try {
        const list = await supplierService.getSuppliers({ search: v });
        setResults(list.slice(0, 8));
      } catch { setResults([]); }
      finally { setSearching(false); }
    }, 280);
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5 block">
          Search Supplier by Name or Phone
        </label>
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          {searching && (
            <Loader2 className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground animate-spin" />
          )}
          <Input
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Type name or phone number..."
            className="pl-10 pr-10 h-12 rounded-xl"
          />
          {query && !searching && (
            <button
              onClick={() => { setQuery(''); setResults([]); }}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <AnimatePresence>
          {results.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="mt-2 glass-card rounded-2xl border border-border/60 overflow-hidden shadow-xl"
            >
              {results.map((s, i) => (
                <button
                  key={s.uuid}
                  onClick={() => { onSelect(s); setQuery(''); setResults([]); }}
                  className={cn(
                    'w-full flex items-center gap-4 px-4 py-3 hover:bg-muted/50 transition-colors text-left',
                    i > 0 && 'border-t border-border/30',
                  )}
                >
                  <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
                    <Truck className="w-4 h-4 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold truncate">{s.name}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {s.supplier_code} {s.phone ? `· ${s.phone}` : ''}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                </button>
              ))}
            </motion.div>
          )}
          {query && !searching && results.length === 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mt-2 p-5 glass-card rounded-2xl border border-border/40 flex items-center justify-between"
            >
              <p className="text-sm text-muted-foreground">
                No supplier found for <strong>"{query}"</strong>
              </p>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 rounded-xl"
                onClick={() => setShowCreate(true)}
              >
                <Plus className="w-3.5 h-3.5" /> Onboard New
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {supplier && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3 p-4 glass-card rounded-2xl border border-primary/20 bg-primary/5"
        >
          <div className="w-11 h-11 rounded-2xl bg-primary/10 flex items-center justify-center flex-shrink-0">
            <Truck className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold truncate">{supplier.name}</p>
            <p className="text-xs text-muted-foreground truncate">
              {supplier.supplier_code}
              {supplier.phone && ` · ${supplier.phone}`}
              {supplier.email && ` · ${supplier.email}`}
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              onClick={() => { setQuery(''); setResults([]); }}
              title="Change supplier"
              className="px-2.5 py-1.5 rounded-lg border border-border/60 text-[10px] font-bold text-muted-foreground hover:text-primary hover:border-primary/40 transition-all"
            >
              Change
            </button>
            <button
              onClick={() => { onSelect(null as unknown as Supplier); }}
              title="Remove supplier"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </motion.div>
      )}

      {!supplier && (
        <button
          onClick={() => setShowCreate(true)}
          className="w-full flex items-center justify-center gap-2 p-4 rounded-2xl border-2 border-dashed border-border/60 text-muted-foreground hover:border-primary/40 hover:text-primary transition-all text-sm font-bold"
        >
          <Plus className="w-4 h-4" />
          Onboard a New Supplier
        </button>
      )}

      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Onboard Supplier"
        size="sm"
      >
        <SupplierForm
          onSubmit={(data) => {
            createSupplier.mutate(data, {
              onSuccess: (newSupplier) => {
                onSelect(newSupplier);
                setShowCreate(false);
                toast.success(`${newSupplier.name} added and selected`);
              },
              onError: (e: unknown) => {
                const err = e as { response?: { data?: { message?: string } } };
                toast.error(err.response?.data?.message ?? 'Failed to onboard supplier');
              },
            });
          }}
          isLoading={createSupplier.isPending}
          onCancel={() => setShowCreate(false)}
        />
      </Modal>
    </div>
  );
}

// ─── Step 2: Items ────────────────────────────────────────────────────────────

interface ItemFormState {
  quantity: string;
  purchase_price: string;
  selling_price: string;
  min_price: string;
  last_price: string;
  discount_per_item: string;
  expiry_date: string;
  use_installment: boolean;
  hp_down_payment: string;
  hp_period_months: string;
  hp_interest_rate: string;
  hp_monthly_payment: string;
}

const EMPTY_FORM: ItemFormState = {
  quantity: '1',
  purchase_price: '',
  selling_price: '',
  min_price: '',
  last_price: '',
  discount_per_item: '0',
  expiry_date: '',
  use_installment: false,
  hp_down_payment: '',
  hp_period_months: '12',
  hp_interest_rate: '0',
  hp_monthly_payment: '',
};

// ─── Price Code Decoder (staff-only utility) ──────────────────────────────────

function PriceCodeDecoder() {
  const [code, setCode] = useState('');
  const decoded = code.trim() ? decodePriceCode(code.trim()) : '';
  const isValid = /^[WKPNRXMBTL.]+$/i.test(code.trim());

  return (
    <details className="group">
      <summary className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground cursor-pointer hover:text-foreground select-none list-none py-1 transition-colors">
        <KeyRound className="w-3 h-3" />
        Price Code Decoder
        <ChevronRight className="w-3 h-3 ml-auto group-open:rotate-90 transition-transform" />
      </summary>
      <div className="mt-2 p-3 rounded-xl border border-dashed border-primary/25 bg-primary/5 flex items-center gap-3">
        <div className="flex-1">
          <input
            className="w-full h-9 rounded-lg bg-background border border-border/40 px-3 font-mono text-sm uppercase tracking-widest focus:outline-none focus:ring-1 focus:ring-primary/50 placeholder:normal-case placeholder:font-normal placeholder:tracking-normal"
            placeholder="Paste price code here…"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            spellCheck={false}
          />
        </div>
        <div className="text-right shrink-0">
          {code.trim() ? (
            isValid ? (
              <>
                <p className="text-xs font-black text-primary">{decoded}</p>
                <p className="text-[9px] text-muted-foreground">decoded price</p>
              </>
            ) : (
              <p className="text-[10px] text-destructive font-bold">invalid code</p>
            )
          ) : (
            <p className="text-[9px] text-muted-foreground">result here</p>
          )}
        </div>
      </div>
    </details>
  );
}

// ─── Items Step ───────────────────────────────────────────────────────────────

function ItemsStep({
  cart,
  onChange,
}: {
  cart: CartItem[];
  onChange: (cart: CartItem[]) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<Product | null>(null);
  const [form, setForm] = useState<ItemFormState>(EMPTY_FORM);
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const search = useCallback((v: string) => {
    setQuery(v);
    clearTimeout(debounce.current);
    if (!v.trim()) { setResults([]); return; }
    debounce.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await productService.getProducts({ search: v });
        setResults(res.slice(0, 10));
      } catch { setResults([]); }
      finally { setSearching(false); }
    }, 280);
  }, []);

  const pick = (p: Product) => {
    setSelected(p);
    setQuery(p.name);
    setResults([]);
    setForm(EMPTY_FORM);
    setEditIdx(null);
  };

  const clearForm = () => {
    setSelected(null);
    setQuery('');
    setResults([]);
    setForm(EMPTY_FORM);
    setEditIdx(null);
  };

  const addItem = () => {
    if (!selected) return;
    const qty = parseFloat(form.quantity);
    const pp = parseFloat(form.purchase_price);
    const sp = parseFloat(form.selling_price);
    if (!qty || qty <= 0) { toast.error('Enter a valid quantity'); return; }
    if (!pp || pp <= 0) { toast.error('Enter the purchase price'); return; }
    if (!sp || sp <= 0) { toast.error('Enter the selling price'); return; }
    if (selected.isExpiryEnabled && !form.expiry_date) {
      toast.error('This product requires an expiry date'); return;
    }

    // Installment plan validation
    let installmentPlan: CartItem['installment_plan'] = null;
    if (form.use_installment && selected.isInstallmentEnabled) {
      const dp = parseFloat(form.hp_down_payment);
      const pm = parseInt(form.hp_period_months);
      const emi = parseFloat(form.hp_monthly_payment);
      const rate = parseFloat(form.hp_interest_rate) || 0;
      if (!dp || dp < 0) { toast.error('Enter a valid down payment'); return; }
      if (!pm || pm < 1) { toast.error('Enter installment period in months'); return; }
      if (dp >= sp) { toast.error('Down payment cannot exceed selling price'); return; }
      if (!emi && rate === 0) { toast.error('Enter interest rate or monthly payment'); return; }

      const principal = sp - dp;
      let resolvedRate = rate;
      let resolvedEmi = emi;
      if (emi > 0 && rate === 0) {
        // Derive rate from EMI
        let lo = 0; let hi = 10;
        for (let i = 0; i < 80; i++) {
          const mid = (lo + hi) / 2;
          const calc = mid === 0 ? principal / pm : (principal * mid * Math.pow(1 + mid, pm)) / (Math.pow(1 + mid, pm) - 1);
          if (calc < emi) lo = mid; else hi = mid;
        }
        resolvedRate = parseFloat((((lo + hi) / 2) * 12 * 100).toFixed(4));
      } else {
        const r = resolvedRate / 100 / 12;
        resolvedEmi = r === 0 ? parseFloat((principal / pm).toFixed(2))
          : parseFloat(((principal * r * Math.pow(1 + r, pm)) / (Math.pow(1 + r, pm) - 1)).toFixed(2));
      }
      installmentPlan = { down_payment: dp, period_months: pm, interest_rate: resolvedRate, monthly_payment: resolvedEmi };
    }

    const item: CartItem = {
      product: selected,
      quantity: qty,
      purchase_price: pp,
      price_code: encodePriceCode(pp),
      selling_price: sp,
      min_price: parseFloat(form.min_price) || 0,
      last_price: parseFloat(form.last_price) || 0,
      discount_per_item: parseFloat(form.discount_per_item) || 0,
      expiry_date: form.expiry_date,
      installment_plan: installmentPlan,
    };

    if (editIdx !== null) {
      const next = [...cart];
      next[editIdx] = item;
      onChange(next);
    } else {
      onChange([...cart, item]);
    }
    clearForm();
  };

  const startEdit = (i: number) => {
    const item = cart[i];
    setSelected(item.product);
    setQuery(item.product.name);
    setResults([]);
    const hp = item.installment_plan;
    setForm({
      quantity: String(item.quantity),
      purchase_price: String(item.purchase_price),
      selling_price: String(item.selling_price),
      min_price: String(item.min_price || ''),
      last_price: '',
      discount_per_item: String(item.discount_per_item || '0'),
      expiry_date: item.expiry_date || '',
      use_installment: !!hp,
      hp_down_payment: hp ? String(hp.down_payment) : '',
      hp_period_months: hp ? String(hp.period_months) : '12',
      hp_interest_rate: hp ? String(hp.interest_rate) : '0',
      hp_monthly_payment: hp ? String(hp.monthly_payment) : '',
    });
    setEditIdx(i);
  };

  const remove = (i: number) => {
    if (editIdx === i) clearForm();
    onChange(cart.filter((_, idx) => idx !== i));
  };

  const f = (key: keyof ItemFormState) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const fieldCls = 'h-10 rounded-xl text-sm';

  const lineTotal =
    parseFloat(form.quantity || '0') * parseFloat(form.purchase_price || '0') -
    parseFloat(form.discount_per_item || '0');

  return (
    <div className="space-y-5">
      {/* Search */}
      <div>
        <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5 block">
          Search Product by Name, SKU or Barcode
        </label>
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground z-10" />
          {searching && (
            <Loader2 className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground animate-spin z-10" />
          )}
          <Input
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Type product name, SKU, or scan barcode..."
            className="pl-10 pr-10 h-12 rounded-xl"
          />
          {query && !searching && (
            <button
              onClick={clearForm}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground z-10"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <AnimatePresence>
          {results.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="mt-2 glass-card rounded-2xl border border-border/60 shadow-xl overflow-hidden z-20 relative"
            >
              {results.map((p, i) => (
                <button
                  key={p.uuid}
                  onClick={() => pick(p)}
                  className={cn(
                    'w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors text-left',
                    i > 0 && 'border-t border-border/30',
                  )}
                >
                  <div className="w-9 h-9 rounded-xl bg-muted/60 flex items-center justify-center flex-shrink-0">
                    <Package className="w-4 h-4 text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold truncate">{p.name}</p>
                    <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                      {p.sku && <span className="font-mono">{p.sku}</span>}
                      {p.barcode && <span>· {p.barcode}</span>}
                      {p.isExpiryEnabled && (
                        <span className="text-amber-500 font-bold flex items-center gap-0.5">
                          <CalendarDays className="w-2.5 h-2.5" /> Expiry
                        </span>
                      )}
                      {p.isWarrantyEnabled && (
                        <span className="text-blue-500 font-bold flex items-center gap-0.5">
                          <ShieldCheck className="w-2.5 h-2.5" /> Warranty
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-muted-foreground uppercase flex-shrink-0">
                    {p.unit}
                  </span>
                </button>
              ))}
            </motion.div>
          )}
          {query.length > 1 && !searching && results.length === 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mt-2 p-4 text-center text-xs text-muted-foreground glass-card rounded-2xl border border-border/40"
            >
              No products found for <strong>"{query}"</strong>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Item entry / edit form */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="glass-card rounded-2xl border border-primary/20 bg-primary/5 p-4 space-y-4">
              {/* Product header */}
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Package className="w-4 h-4 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold truncate">{selected.name}</p>
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                    {selected.sku && <span className="font-mono">{selected.sku}</span>}
                    {selected.barcode && <span>· {selected.barcode}</span>}
                    <span className="text-muted-foreground">· {selected.unit}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {selected.isExpiryEnabled && (
                    <span className="flex items-center gap-1 px-2 py-1 rounded-full text-[9px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
                      <CalendarDays className="w-2.5 h-2.5" /> Expiry
                    </span>
                  )}
                  {selected.isWarrantyEnabled && (
                    <span className="flex items-center gap-1 px-2 py-1 rounded-full text-[9px] font-bold bg-blue-500/10 text-blue-600 border border-blue-500/20">
                      <ShieldCheck className="w-2.5 h-2.5" /> Warranty
                    </span>
                  )}
                  {editIdx !== null && (
                    <span className="px-2 py-1 rounded-full text-[9px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
                      Editing #{editIdx + 1}
                    </span>
                  )}
                </div>
              </div>

              {/* Fields grid */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1 block">
                    Quantity *
                  </label>
                  <Input type="number" step="0.001" min="0.001"
                    value={form.quantity} onChange={f('quantity')}
                    className={fieldCls} placeholder="0" />
                </div>

                <div>
                  <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1 block">
                    Purchase Price * <span className="text-muted-foreground/60 normal-case font-normal">(per unit)</span>
                  </label>
                  <Input type="number" step="0.01" min="0"
                    value={form.purchase_price} onChange={f('purchase_price')}
                    className={fieldCls} placeholder="0.00" />
                </div>

                {/* ── Price Code ── auto-generated proprietary cipher */}
                <div>
                  <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1 flex items-center gap-1.5">
                    <KeyRound className="w-3 h-3 text-primary/70" />
                    Price Code
                    <span className="text-[8px] font-semibold text-muted-foreground/50 normal-case tracking-normal">(auto · internal use)</span>
                  </label>
                  <div className={cn(
                    'flex items-center gap-2 h-10 rounded-xl border border-dashed border-primary/30 bg-primary/5 px-3 transition-opacity',
                    !form.purchase_price && 'opacity-40',
                  )}>
                    <KeyRound className="w-3.5 h-3.5 text-primary/50 shrink-0" />
                    <span className="font-mono font-black text-sm tracking-[0.22em] text-primary flex-1 select-all">
                      {form.purchase_price ? encodePriceCode(form.purchase_price) : '—'}
                    </span>
                    {form.purchase_price && (
                      <button
                        type="button"
                        title="Copy price code"
                        onClick={() => {
                          navigator.clipboard.writeText(encodePriceCode(form.purchase_price));
                          toast.success('Price code copied');
                        }}
                        className="text-muted-foreground/40 hover:text-primary transition-colors"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1 block">
                    Selling Price *
                  </label>
                  <Input type="number" step="0.01" min="0"
                    value={form.selling_price} onChange={f('selling_price')}
                    className={fieldCls} placeholder="0.00" />
                </div>

                <div>
                  <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1 block">
                    Min. Selling Price
                  </label>
                  <Input type="number" step="0.01" min="0"
                    value={form.min_price} onChange={f('min_price')}
                    className={fieldCls} placeholder="0.00" />
                </div>

                <div>
                  <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1 block">
                    Last Price <span className="text-muted-foreground/60 normal-case font-normal">(reference)</span>
                  </label>
                  <Input type="number" step="0.01" min="0"
                    value={form.last_price} onChange={f('last_price')}
                    className={fieldCls} placeholder="0.00" />
                </div>

                <div>
                  <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1 block">
                    Discount / Unit
                  </label>
                  <Input type="number" step="0.01" min="0"
                    value={form.discount_per_item} onChange={f('discount_per_item')}
                    className={fieldCls} placeholder="0.00" />
                </div>

                {/* Expiry date — only if product has expiry enabled */}
                {selected.isExpiryEnabled && (
                  <div className="col-span-2">
                    <label className="text-[9px] font-black text-amber-600 uppercase tracking-widest mb-1 block flex items-center gap-1">
                      <CalendarDays className="w-3 h-3" /> Expiry Date *
                    </label>
                    <Input type="date"
                      value={form.expiry_date} onChange={f('expiry_date')}
                      className={cn(fieldCls, 'border-amber-500/40')} />
                  </div>
                )}

                {/* Warranty note — only if product has warranty enabled */}
                {selected.isWarrantyEnabled && (
                  <div className="col-span-2 flex items-center gap-2 p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-700 text-xs font-bold">
                    <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                    This product has warranty tracking enabled. Warranty terms are managed per product.
                  </div>
                )}

                {/* ── Installment / Hire-Purchase plan (only for eligible products) ── */}
                {selected.isInstallmentEnabled && (
                  <div className="col-span-2 rounded-xl border border-violet-400/30 bg-violet-50/40 dark:bg-violet-950/20 overflow-hidden">
                    {/* Toggle header */}
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, use_installment: !p.use_installment, hp_monthly_payment: '' }))}
                      className="w-full flex items-center justify-between px-3 py-2.5 text-left"
                    >
                      <div className="flex items-center gap-2">
                        <CreditCard className="w-3.5 h-3.5 text-violet-600" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-violet-700 dark:text-violet-400">
                          Hire Purchase / Installment Plan
                        </span>
                      </div>
                      <div className={cn(
                        'w-9 h-5 rounded-full flex items-center transition-colors',
                        form.use_installment ? 'bg-violet-600 justify-end pr-0.5' : 'bg-muted justify-start pl-0.5',
                      )}>
                        <div className="w-4 h-4 rounded-full bg-white shadow-sm" />
                      </div>
                    </button>

                    {form.use_installment && (
                      <div className="px-3 pb-3 space-y-3 border-t border-violet-300/30">
                        <div className="grid grid-cols-2 gap-2 pt-2">
                          <div>
                            <label className="text-[9px] font-black text-violet-700 uppercase tracking-widest mb-1 block">Down Payment *</label>
                            <Input type="number" step="0.01" min="0"
                              value={form.hp_down_payment}
                              onChange={(e) => {
                                setForm((p) => {
                                  const dp = parseFloat(e.target.value) || 0;
                                  const sp = parseFloat(p.selling_price) || 0;
                                  const pm = parseInt(p.hp_period_months) || 12;
                                  const rate = parseFloat(p.hp_interest_rate) || 0;
                                  const principal = sp - dp;
                                  if (principal > 0 && rate > 0) {
                                    const r = rate / 100 / 12;
                                    const emi = r === 0 ? (principal / pm) : (principal * r * Math.pow(1 + r, pm)) / (Math.pow(1 + r, pm) - 1);
                                    return { ...p, hp_down_payment: e.target.value, hp_monthly_payment: emi.toFixed(2) };
                                  }
                                  return { ...p, hp_down_payment: e.target.value, hp_monthly_payment: '' };
                                });
                              }}
                              className={cn(fieldCls, 'border-violet-300/50')} placeholder="0.00" />
                          </div>
                          <div>
                            <label className="text-[9px] font-black text-violet-700 uppercase tracking-widest mb-1 block">Period (months) *</label>
                            <Input type="number" step="1" min="1" max="360"
                              value={form.hp_period_months}
                              onChange={(e) => {
                                setForm((p) => {
                                  const pm = parseInt(e.target.value) || 12;
                                  const dp = parseFloat(p.hp_down_payment) || 0;
                                  const sp = parseFloat(p.selling_price) || 0;
                                  const rate = parseFloat(p.hp_interest_rate) || 0;
                                  const principal = sp - dp;
                                  if (principal > 0 && rate > 0) {
                                    const r = rate / 100 / 12;
                                    const emi = r === 0 ? (principal / pm) : (principal * r * Math.pow(1 + r, pm)) / (Math.pow(1 + r, pm) - 1);
                                    return { ...p, hp_period_months: e.target.value, hp_monthly_payment: emi.toFixed(2) };
                                  }
                                  return { ...p, hp_period_months: e.target.value };
                                });
                              }}
                              className={cn(fieldCls, 'border-violet-300/50')} placeholder="12" />
                          </div>
                          <div>
                            <label className="text-[9px] font-black text-violet-700 uppercase tracking-widest mb-1 block">Annual Rate (%)</label>
                            <Input type="number" step="0.01" min="0" max="100"
                              value={form.hp_interest_rate}
                              onChange={(e) => {
                                setForm((p) => {
                                  const rate = parseFloat(e.target.value) || 0;
                                  const dp = parseFloat(p.hp_down_payment) || 0;
                                  const sp = parseFloat(p.selling_price) || 0;
                                  const pm = parseInt(p.hp_period_months) || 12;
                                  const principal = sp - dp;
                                  if (principal > 0) {
                                    const r = rate / 100 / 12;
                                    const emi = r === 0 ? (principal / pm) : (principal * r * Math.pow(1 + r, pm)) / (Math.pow(1 + r, pm) - 1);
                                    return { ...p, hp_interest_rate: e.target.value, hp_monthly_payment: emi.toFixed(2) };
                                  }
                                  return { ...p, hp_interest_rate: e.target.value };
                                });
                              }}
                              className={cn(fieldCls, 'border-violet-300/50')} placeholder="0" />
                          </div>
                          <div>
                            <label className="text-[9px] font-black text-violet-700 uppercase tracking-widest mb-1 block">Monthly EMI</label>
                            <Input type="number" step="0.01" min="0"
                              value={form.hp_monthly_payment}
                              onChange={(e) => setForm((p) => ({ ...p, hp_monthly_payment: e.target.value, hp_interest_rate: '0' }))}
                              className={cn(fieldCls, 'border-violet-300/50')} placeholder="auto-calc" />
                          </div>
                        </div>
                        {/* Summary */}
                        {form.hp_monthly_payment && form.hp_period_months && form.hp_down_payment && (
                          <div className="rounded-lg bg-violet-600/10 border border-violet-400/20 px-3 py-2 text-[10px] text-violet-700 dark:text-violet-400 grid grid-cols-3 gap-2">
                            <div><span className="font-bold">Down:</span> {fmt(parseFloat(form.hp_down_payment) || 0)}</div>
                            <div><span className="font-bold">EMI:</span> {fmt(parseFloat(form.hp_monthly_payment) || 0)}/mo</div>
                            <div><span className="font-bold">Total:</span> {fmt((parseFloat(form.hp_down_payment) || 0) + (parseFloat(form.hp_monthly_payment) || 0) * (parseInt(form.hp_period_months) || 0))}</div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Line total */}
              {form.purchase_price && form.quantity && (
                <div className="flex items-center justify-between text-xs bg-muted/40 rounded-xl px-3 py-2 border border-border/30">
                  <span className="text-muted-foreground font-bold">
                    Line Total ({form.quantity} × {form.purchase_price}
                    {parseFloat(form.discount_per_item) > 0 ? ` − ${form.discount_per_item}` : ''})
                  </span>
                  <span className="font-bold text-primary text-sm">{fmt(Math.max(lineTotal, 0))}</span>
                </div>
              )}

              <div className="flex gap-2">
                <Button onClick={addItem} className="flex-1 gap-2 rounded-xl">
                  {editIdx !== null ? <Pencil className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  {editIdx !== null ? 'Update Item' : 'Add to Order'}
                </Button>
                <Button variant="outline" className="rounded-xl" onClick={clearForm}>
                  Cancel
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cart list */}
      {cart.length > 0 ? (
        <div className="space-y-2">
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
            <ShoppingBag className="w-3 h-3" /> Order Items ({cart.length})
          </p>
          {cart.map((item, i) => {
            const lineTotal = item.quantity * item.purchase_price - (item.discount_per_item || 0);
            const isBeingEdited = editIdx === i;
            return (
              <div
                key={`${item.product.uuid}-${i}`}
                className={cn(
                  'glass-card rounded-xl border p-3 flex items-center gap-3 transition-all',
                  isBeingEdited
                    ? 'border-primary/40 bg-primary/5'
                    : 'border-border/40 hover:border-border/80',
                )}
              >
                <div className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center flex-shrink-0">
                  <Package className="w-4 h-4 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold truncate">{item.product.name}</p>
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5 flex-wrap">
                    <span className="font-bold">{item.quantity} {item.product.unit}</span>
                    <span>× {fmt(item.purchase_price)}</span>
                    {item.price_code && (
                      <span className="inline-flex items-center gap-1 font-mono font-black tracking-wider text-primary/80 bg-primary/8 border border-primary/20 px-1.5 py-0.5 rounded-md">
                        <KeyRound className="w-2.5 h-2.5" />
                        {item.price_code}
                      </span>
                    )}
                    <span className="text-emerald-500">sell {fmt(item.selling_price)}</span>
                    {item.discount_per_item > 0 && (
                      <span className="text-amber-500">−{fmt(item.discount_per_item)}/unit</span>
                    )}
                    {item.expiry_date && (
                      <span className="flex items-center gap-0.5 text-amber-600">
                        <CalendarDays className="w-2.5 h-2.5" /> {item.expiry_date}
                      </span>
                    )}
                    {item.installment_plan && (
                      <span className="flex items-center gap-0.5 text-violet-600 font-bold">
                        <CreditCard className="w-2.5 h-2.5" /> HP {item.installment_plan.period_months}mo
                      </span>
                    )}
                  </div>
                </div>
                <span className="text-sm font-bold text-primary flex-shrink-0">{fmt(lineTotal)}</span>
                <div className="flex gap-1 flex-shrink-0">
                  <button
                    onClick={() => startEdit(i)}
                    title="Edit item"
                    className={cn(
                      'w-7 h-7 rounded-lg flex items-center justify-center transition-all',
                      isBeingEdited
                        ? 'bg-primary/20 text-primary'
                        : 'bg-muted/40 hover:bg-primary/10 hover:text-primary',
                    )}
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => remove(i)}
                    title="Remove item"
                    className="w-7 h-7 rounded-lg bg-muted/40 flex items-center justify-center hover:bg-destructive/10 hover:text-destructive transition-all"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-10 rounded-2xl border-2 border-dashed border-border/40 text-center">
          <ShoppingBag className="w-10 h-10 text-muted-foreground/30 mb-3" />
          <p className="text-sm text-muted-foreground font-medium">
            Search and add products to the order
          </p>
        </div>
      )}

      {/* Decoder — collapsible, staff-only */}
      <PriceCodeDecoder />
    </div>
  );
}

// ─── Step 3: Payment ─────────────────────────────────────────────────────────

/** On a credit bill: what is paid now, by cash or bank; the rest stays as credit */
function PaidNowFields({
  total,
  value,
  method,
  bankUuid,
  banks,
  onChange,
  paying,
}: {
  total: number;
  value: string;
  method: 'cash' | 'bank';
  bankUuid: string;
  banks: BankAccount[];
  onChange: (d: Partial<PaymentDetails>) => void;
  paying: string;
}) {
  const paid = Number(value) || 0;
  const left = Math.round((total - paid) * 100) / 100;
  return (
    <div className="rounded-xl border border-border/40 p-3 space-y-2">
      <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
        <div>
          <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5 block">
            {paying} (optional)
          </label>
          <Input type="number" min="0" step="0.01" placeholder="0.00" value={value}
            onChange={(e) => onChange({ paid_now: e.target.value })} className="h-11 rounded-xl" />
        </div>
        <div className="flex rounded-xl border border-border/50 p-1 h-11">
          {(['cash', 'bank'] as const).map((m) => (
            <button key={m} type="button" onClick={() => onChange({ paid_now_method: m })}
              className={cn('px-3 rounded-lg text-xs font-bold capitalize', method === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
              {m}
            </button>
          ))}
        </div>
      </div>
      {paid > 0 && method === 'bank' && (
        <select className="w-full h-11 rounded-xl border border-border/50 bg-background px-3 text-sm"
          value={bankUuid} onChange={(e) => onChange({ paid_now_bank_uuid: e.target.value })}>
          <option value="">Select bank account…</option>
          {banks.map((b) => <option key={b.uuid} value={b.uuid}>{b.bank_name}{b.account_number ? ` (${b.account_number})` : ''}</option>)}
        </select>
      )}
      {paid > 0 && (
        <p className={cn('text-xs font-bold', left <= 0 ? 'text-rose-600' : 'text-muted-foreground')}>
          {left <= 0
            ? 'This covers the whole bill: choose Cash or Bank instead of Credit.'
            : `Paid now ${paid.toLocaleString('en-US', { minimumFractionDigits: 2 })} · on credit ${left.toLocaleString('en-US', { minimumFractionDigits: 2 })}`}
        </p>
      )}
    </div>
  );
}

function PaymentStep({
  mode,
  onMode,
  details,
  onDetails,
  totalAmount,
  supplierUuid,
}: {
  mode: PaymentMode;
  onMode: (m: PaymentMode) => void;
  details: PaymentDetails;
  onDetails: (d: PaymentDetails) => void;
  totalAmount: number;
  supplierUuid: string;
}) {
  const { data: banks = [], isLoading: banksLoading } = useFinanceBanks();
  const chequeDate = details.cheque_issued_date || today();
  const { data: existingCheques = [], isLoading: chequesLoading } = useChequesForDate(
    mode === 'cheque' ? chequeDate : null,
  );

  const MODES: { key: PaymentMode; label: string; icon: typeof Banknote }[] = [
    { key: 'cash', label: 'Cash', icon: Banknote },
    { key: 'credit', label: 'Credit', icon: Clock },
    { key: 'cheque', label: 'Cheque', icon: Receipt },
    { key: 'bank', label: 'Bank Transfer', icon: Landmark },
  ];

  const set = (partial: Partial<PaymentDetails>) => onDetails({ ...details, ...partial });

  return (
    <div className="space-y-5">
      {/* Mode selector */}
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">
          Payment Method
        </p>
        <div className="grid grid-cols-4 gap-2">
          {MODES.map((m) => (
            <button
              key={m.key}
              onClick={() => onMode(m.key)}
              className={cn(
                'flex flex-col items-center gap-2 py-4 px-2 rounded-2xl border-2 transition-all',
                mode === m.key
                  ? 'border-primary bg-primary/5 text-primary'
                  : 'border-border/40 text-muted-foreground hover:border-border',
              )}
            >
              <m.icon className="w-5 h-5" />
              <span className="text-[9px] font-black uppercase tracking-widest">{m.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Amount summary */}
      <div className="flex items-center justify-between p-4 glass-card rounded-2xl border border-border/40 bg-muted/20">
        <span className="text-sm text-muted-foreground font-bold">Total Amount Due</span>
        <span className="text-2xl font-black text-primary">{fmt(totalAmount)}</span>
      </div>

      {/* ── Cash ── */}
      {mode === 'cash' && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-3"
        >
          <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 text-xs font-bold">
            <Banknote className="w-4 h-4 flex-shrink-0" />
            Cash payment will be recorded as an outgoing cash transaction.
          </div>
          <div>
            <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5 block">
              Reason / Notes *
            </label>
            <Input
              value={details.cash_reason || ''}
              onChange={(e) => set({ cash_reason: e.target.value })}
              placeholder="e.g. Paid for purchase order..."
              className="h-11 rounded-xl"
            />
          </div>
        </motion.div>
      )}

      {/* ── Credit ── */}
      {mode === 'credit' && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-3"
        >
          <div className="flex items-center gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 text-xs font-bold">
            <Clock className="w-4 h-4 flex-shrink-0" />
            A credit payable will be created linked to this supplier. A due date is required.
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5 block">
                Start Date
              </label>
              <Input
                type="date"
                value={today()}
                readOnly
                className="h-11 rounded-xl bg-muted/30 cursor-default"
              />
            </div>
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5 block">
                Due Date *
              </label>
              <Input
                type="date"
                min={today()}
                value={details.due_date || ''}
                onChange={(e) => set({ due_date: e.target.value })}
                className="h-11 rounded-xl"
              />
            </div>
          </div>
          <PaidNowFields
            total={totalAmount}
            value={details.paid_now ?? ''}
            method={details.paid_now_method ?? 'cash'}
            bankUuid={details.paid_now_bank_uuid ?? ''}
            banks={banks}
            onChange={(d) => set(d)}
            paying="Paid to the supplier now"
          />
        </motion.div>
      )}

      {/* ── Cheque ── */}
      {mode === 'cheque' && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          {/* Date picker to load existing cheques */}
          <div>
            <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5 block flex items-center gap-1.5">
              <Calendar className="w-3 h-3" /> Issued Date
            </label>
            <Input
              type="date"
              value={chequeDate}
              onChange={(e) => set({ cheque_issued_date: e.target.value })}
              className="h-11 rounded-xl"
            />
          </div>

          {/* Existing cheques for this date */}
          {chequesLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground text-xs p-3 glass-card rounded-xl border border-border/40">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading cheques for this date...
            </div>
          ) : existingCheques.length > 0 ? (
            <div className="space-y-2">
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
                <Receipt className="w-3 h-3" />
                {existingCheques.length} Cheque(s) Already Recorded for {chequeDate}
              </p>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {existingCheques.map((c) => (
                  <div
                    key={c.uuid}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-muted/30 border border-border/30 text-xs"
                  >
                    <div>
                      <span className="font-bold font-mono">{c.cheque_no}</span>
                      <span className="text-muted-foreground ml-2">
                        {c.transaction_type === 'out' ? 'Outgoing' : 'Incoming'}
                      </span>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">{fmt(c.amount)}</p>
                      <p className="text-muted-foreground text-[10px]">{c.status}</p>
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-primary/5 border border-primary/20 text-xs font-bold">
                  <span>Total on this date</span>
                  <span className="text-primary">
                    {fmt(existingCheques.reduce((s, c) => s + Number(c.amount), 0))}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground italic">No cheques recorded for this date.</p>
          )}

          {/* New cheque form */}
          <div className="space-y-3 pt-2 border-t border-border/30">
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              New Cheque Details
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1 block">
                  Cheque No. *
                </label>
                <Input
                  value={details.cheque_no || ''}
                  onChange={(e) => set({ cheque_no: e.target.value })}
                  placeholder="e.g. 000123"
                  className="h-10 rounded-xl"
                />
              </div>
              <div>
                <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1 block">
                  Cheque Due Date
                </label>
                <Input
                  type="date"
                  value={details.cheque_due_date || ''}
                  onChange={(e) => set({ cheque_due_date: e.target.value })}
                  className="h-10 rounded-xl"
                />
              </div>
            </div>
            <div>
              <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1 block">
                Bank Account *
              </label>
              {banksLoading ? (
                <div className="h-10 rounded-xl bg-muted/30 flex items-center px-3 text-xs text-muted-foreground">
                  <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" /> Loading banks...
                </div>
              ) : (
                <select
                  value={details.cheque_bank_uuid || ''}
                  onChange={(e) => set({ cheque_bank_uuid: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-border/60 bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">Select bank account</option>
                  {banks.map((b: BankAccount) => (
                    <option key={b.uuid} value={b.uuid}>
                      {b.bank_name} — {b.account_number} ({b.account_holder_name})
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div>
              <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1 block">
                Notes
              </label>
              <Input
                value={details.cheque_reason || ''}
                onChange={(e) => set({ cheque_reason: e.target.value })}
                placeholder="Optional notes..."
                className="h-10 rounded-xl"
              />
            </div>
          </div>
        </motion.div>
      )}

      {/* ── Bank Transfer ── */}
      {mode === 'bank' && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-3"
        >
          <div className="flex items-center gap-3 p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-700 text-xs font-bold">
            <Building2 className="w-4 h-4 flex-shrink-0" />
            A bank debit transaction will be recorded for the selected account.
          </div>
          <div>
            <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1.5 block">
              Bank Account *
            </label>
            {banksLoading ? (
              <div className="h-11 rounded-xl bg-muted/30 flex items-center px-3 text-xs text-muted-foreground">
                <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" /> Loading banks...
              </div>
            ) : banks.length === 0 ? (
              <div className="h-11 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center px-3 text-xs text-amber-700 font-bold gap-2">
                <AlertCircle className="w-4 h-4" />
                No bank accounts found. Add one in Finance first.
              </div>
            ) : (
              <select
                value={details.bank_uuid || ''}
                onChange={(e) => set({ bank_uuid: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-border/60 bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">Select bank account</option>
                {banks.map((b: BankAccount) => (
                  <option key={b.uuid} value={b.uuid}>
                    {b.bank_name} — {b.account_number} ({b.account_holder_name})
                  </option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1.5 block">
              Reason / Reference *
            </label>
            <Input
              value={details.bank_reason || ''}
              onChange={(e) => set({ bank_reason: e.target.value })}
              placeholder="e.g. Transfer for purchase order..."
              className="h-11 rounded-xl"
            />
          </div>
        </motion.div>
      )}
    </div>
  );
}

// ─── Step 4: Review ───────────────────────────────────────────────────────────

function ReviewStep({
  supplier,
  cart,
  mode,
  details,
  grossTotal,
  totalDiscount,
  netTotal,
}: {
  supplier: Supplier;
  cart: CartItem[];
  mode: PaymentMode;
  details: PaymentDetails;
  grossTotal: number;
  totalDiscount: number;
  netTotal: number;
}) {
  const modeLabel: Record<PaymentMode, string> = {
    cash: 'Cash Payment',
    credit: 'Credit (Payable)',
    cheque: 'Cheque',
    bank: 'Bank Transfer',
  };

  return (
    <div className="space-y-5">
      {/* Supplier */}
      <div className="glass-card rounded-2xl border border-border/40 p-4">
        <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-2">
          Supplier
        </p>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <Truck className="w-5 h-5 text-primary" />
          </div>
          <div>
            <p className="font-bold">{supplier.name}</p>
            <p className="text-xs text-muted-foreground">
              {supplier.supplier_code}
              {supplier.phone && ` · ${supplier.phone}`}
            </p>
          </div>
        </div>
      </div>

      {/* Items */}
      <div className="glass-card rounded-2xl border border-border/40 p-4 space-y-2">
        <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-3">
          Items ({cart.length})
        </p>
        {cart.map((item, i) => {
          const lineTotal = item.quantity * item.purchase_price - (item.discount_per_item || 0);
          return (
            <div key={i} className="flex items-center gap-3 text-sm">
              <div className="flex-1 min-w-0">
                <p className="font-bold truncate">{item.product.name}</p>
                <p className="text-[10px] text-muted-foreground">
                  {item.quantity} × {fmt(item.purchase_price)}
                  {item.discount_per_item > 0 && ` (−${fmt(item.discount_per_item)})`}
                  {' → sell @ '}{fmt(item.selling_price)}
                </p>
              </div>
              <span className="font-bold text-primary flex-shrink-0">{fmt(lineTotal)}</span>
            </div>
          );
        })}
        <div className="pt-3 mt-2 border-t border-border/30 space-y-1">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Gross</span>
            <span className="font-bold">{fmt(grossTotal)}</span>
          </div>
          {totalDiscount > 0 && (
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Discount</span>
              <span className="font-bold text-amber-500">− {fmt(totalDiscount)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-black">
            <span>Total</span>
            <span className="text-primary">{fmt(netTotal)}</span>
          </div>
        </div>
      </div>

      {/* Payment */}
      <div className="glass-card rounded-2xl border border-border/40 p-4 space-y-2">
        <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-3">
          Payment
        </p>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Method</span>
          <span className="font-bold">{modeLabel[mode]}</span>
        </div>
        {mode === 'credit' && Number(details.paid_now) > 0 && (
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Paid now ({details.paid_now_method ?? 'cash'})</span>
            <span className="font-bold">{Number(details.paid_now).toFixed(2)}</span>
          </div>
        )}
        {mode === 'credit' && details.due_date && (
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Due Date</span>
            <span className="font-bold text-amber-600">{details.due_date}</span>
          </div>
        )}
        {mode === 'cheque' && details.cheque_no && (
          <>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Cheque No.</span>
              <span className="font-bold font-mono">{details.cheque_no}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Issued Date</span>
              <span className="font-bold">{details.cheque_issued_date || today()}</span>
            </div>
          </>
        )}
      </div>

      <div className="flex items-center gap-2 p-3 rounded-xl bg-muted/30 border border-border/30 text-xs text-muted-foreground">
        <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
        On confirm, this purchase will be created, received, stock updated, and payment recorded — all atomically.
      </div>
    </div>
  );
}

// ─── Purchase Detail Drawer ───────────────────────────────────────────────────

function PurchaseDetailModal({
  uuid,
  onClose,
  onLoadDraft,
  onReceive,
  onCancel,
  receivePending,
  cancelPending,
}: {
  uuid: string | null;
  onClose: () => void;
  onLoadDraft: (uuid: string) => void;
  onReceive: (uuid: string) => void;
  onCancel: (uuid: string) => void;
  receivePending: boolean;
  cancelPending: boolean;
}) {
  const { data: purchase, isLoading } = usePurchaseDetail(uuid);

  if (!uuid) return null;

  const statusConfig: Record<string, { label: string; cls: string }> = {
    draft:              { label: 'Draft',          cls: 'bg-amber-500/10 text-amber-600 border-amber-500/20' },
    ordered:            { label: 'Ordered',        cls: 'bg-blue-500/10 text-blue-600 border-blue-500/20' },
    received:           { label: 'Received',       cls: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' },
    cancelled:          { label: 'Cancelled',      cls: 'bg-destructive/10 text-destructive border-destructive/20' },
    returned:           { label: 'Returned',       cls: 'bg-orange-500/10 text-orange-600 border-orange-500/20' },
    partially_returned: { label: 'Partial Return', cls: 'bg-orange-500/10 text-orange-600 border-orange-500/20' },
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sup = purchase ? (purchase as any).supplier : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative z-10 w-full max-w-2xl max-h-[90vh] flex flex-col bg-card rounded-3xl border border-border/50 shadow-2xl overflow-hidden">

        {/* ── Header ── */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/40 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/20 flex-shrink-0">
              <FileCheck className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="font-black font-mono text-base leading-tight">
                {isLoading ? (
                  <span className="inline-block w-24 h-4 rounded bg-muted/50 animate-pulse" />
                ) : (
                  purchase?.purchase_no ?? '—'
                )}
              </h2>
              <p className="text-[11px] text-muted-foreground mt-0.5">Purchase Order Detail</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-muted/40 flex items-center justify-center hover:bg-muted/70 transition-colors flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ── Scrollable body ── */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 min-h-0">
          {isLoading ? (
            <div className="space-y-4">
              {[80, 96, 72, 140].map((h, i) => (
                <div key={i} style={{ height: h }} className="rounded-2xl bg-muted/30 animate-pulse" />
              ))}
            </div>
          ) : purchase ? (
            <>
              {/* Status + Date */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className={cn(
                  'px-3 py-1.5 rounded-full text-xs font-bold border',
                  statusConfig[purchase.status]?.cls ?? 'bg-muted/30 text-muted-foreground border-border/30',
                )}>
                  {statusConfig[purchase.status]?.label ?? purchase.status}
                </span>
                <div className="text-right">
                  <p className="text-sm font-bold">{fmtDate(purchase.purchased_at)}</p>
                  <p className="text-[10px] text-muted-foreground">Purchase date</p>
                </div>
              </div>

              {/* Two-column info row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Supplier card */}
                <div className="rounded-2xl border border-border/40 bg-muted/10 p-4">
                  <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-3">Supplier</p>
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <Truck className="w-4 h-4 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm truncate">{sup?.name ?? '—'}</p>
                      {sup?.phone && <p className="text-[11px] text-muted-foreground mt-0.5">{sup.phone}</p>}
                      {sup?.email && <p className="text-[11px] text-muted-foreground">{sup.email}</p>}
                    </div>
                  </div>
                </div>

                {/* Financial summary card */}
                <div className="rounded-2xl border border-border/40 bg-muted/10 p-4">
                  <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-3">Financial Summary</p>
                  <div className="space-y-1.5">
                    {[
                      { label: 'Gross Amount', value: fmt(Number(purchase.gross_amount)), highlight: false },
                      { label: 'Total Discount', value: `− ${fmt(Number(purchase.total_discount))}`, highlight: false, amber: true },
                    ].map(({ label, value, amber }) => (
                      <div key={label} className="flex justify-between text-xs">
                        <span className="text-muted-foreground">{label}</span>
                        <span className={cn('font-bold', amber && Number(purchase.total_discount) > 0 && 'text-amber-500')}>{value}</span>
                      </div>
                    ))}
                    <div className="flex justify-between items-center pt-2 mt-1 border-t border-border/30">
                      <span className="text-sm font-bold">Net Total</span>
                      <span className="text-base font-black text-primary">{fmt(Number(purchase.total_amount))}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Items table */}
              {purchase.items && purchase.items.length > 0 && (
                <div className="rounded-2xl border border-border/40 overflow-hidden">
                  <div className="px-4 py-3 bg-muted/20 border-b border-border/30 flex items-center justify-between">
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">
                      Items
                    </p>
                    <span className="text-[10px] font-bold bg-muted/40 px-2 py-0.5 rounded-full">
                      {purchase.items.length} {purchase.items.length === 1 ? 'product' : 'products'}
                    </span>
                  </div>

                  <div className="divide-y divide-border/20">
                    {purchase.items.map((item, i) => {
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      const prod = (item as any).product;
                      const qty   = Number(item.quantity);
                      const pp    = Number(item.purchase_price);
                      const sp    = Number(item.selling_price);
                      const disc  = Number(item.discount_per_item) || 0;
                      const lineTotal = qty * pp - disc;

                      return (
                        <div key={item.uuid ?? i} className="flex items-start gap-3 px-4 py-3 hover:bg-muted/10 transition-colors">
                          {/* Index */}
                          <span className="w-6 h-6 rounded-lg bg-muted/40 flex items-center justify-center text-[10px] font-black flex-shrink-0 mt-0.5">
                            {i + 1}
                          </span>

                          {/* Product info */}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold truncate">{prod?.name ?? item.stock_uuid}</p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[10px] text-muted-foreground">
                              <span className="font-mono">{qty} {prod?.unit ?? 'units'}</span>
                              <span>Buy: <span className="font-bold text-foreground">{fmt(pp)}</span></span>
                              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                              {(item as any).price_code && (
                                <span className="inline-flex items-center gap-1 font-mono font-black tracking-wider text-primary/80 bg-primary/8 border border-primary/20 px-1.5 py-0.5 rounded-md text-[9px]">
                                  <KeyRound className="w-2.5 h-2.5" />
                                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                                  {(item as any).price_code}
                                </span>
                              )}
                              {sp > 0 && <span>Sell: <span className="font-bold text-emerald-500">{fmt(sp)}</span></span>}
                              {disc > 0 && <span className="text-amber-500">Disc: {fmt(disc)}/unit</span>}
                              {item.expiry_date && (
                                <span className="text-amber-600 flex items-center gap-0.5">
                                  <CalendarDays className="w-2.5 h-2.5" />
                                  Exp: {item.expiry_date}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Line total */}
                          <span className="text-sm font-black text-primary flex-shrink-0 pt-0.5">
                            {fmt(lineTotal)}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Items subtotal footer */}
                  <div className="px-4 py-3 bg-muted/10 border-t border-border/30 flex justify-between items-center">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                      {purchase.items.length} items total
                    </span>
                    <span className="text-sm font-black text-primary">{fmt(Number(purchase.total_amount))}</span>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              <Package className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="text-sm font-medium">Purchase not found</p>
            </div>
          )}
        </div>

        {/* ── Footer actions ── */}
        {purchase && (purchase.status === 'draft' || purchase.status === 'ordered') && (
          <div className="px-6 py-4 border-t border-border/40 bg-muted/5 flex flex-wrap gap-2 flex-shrink-0">
            {purchase.status === 'draft' && (
              <Button
                className="flex-1 gap-2 rounded-xl"
                onClick={() => { onLoadDraft(purchase.uuid); onClose(); }}
              >
                <Pencil className="w-4 h-4" />
                Continue Draft
              </Button>
            )}
            {purchase.status === 'ordered' && (
              <Button
                className="flex-1 gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={() => onReceive(purchase.uuid)}
                disabled={receivePending}
              >
                {receivePending
                  ? <Loader2 className="w-4 h-4 animate-spin" />
                  : <CheckCircle2 className="w-4 h-4" />}
                Mark as Received
              </Button>
            )}
            <Button
              variant="outline"
              className="flex-1 gap-2 rounded-xl text-destructive border-destructive/30 hover:bg-destructive/10"
              onClick={() => onCancel(purchase.uuid)}
              disabled={cancelPending}
            >
              {cancelPending
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <XCircle className="w-4 h-4" />}
              Cancel Order
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Purchase History List ────────────────────────────────────────────────────

function HistoryTab({ onLoadDraft }: { onLoadDraft: (uuid: string) => void }) {
  const receive = useReceivePurchase();
  const cancel = useCancelPurchase();
  const [viewUuid, setViewUuid] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const searchTerm = useDebouncedValue(search.trim());
  const { data, isLoading, isRefetching, refetch } = usePurchases({
    page,
    limit: 20,
    ...(searchTerm && { search: searchTerm }),
  });
  const purchases = data?.purchases ?? [];

  const totalSpend = data?.summary?.total_spend ?? 0;
  const drafts = data?.summary?.draft ?? 0;
  const pending = data?.summary?.ordered ?? 0;

  const statusCfg: Record<string, { label: string; cls: string }> = {
    draft:              { label: 'Draft',            cls: 'bg-amber-500/10 text-amber-600 border border-amber-500/20' },
    ordered:            { label: 'Ordered',          cls: 'bg-blue-500/10 text-blue-600 border border-blue-500/20' },
    received:           { label: 'Received',         cls: 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20' },
    cancelled:          { label: 'Cancelled',        cls: 'bg-destructive/10 text-destructive border border-destructive/20' },
    returned:           { label: 'Returned',         cls: 'bg-orange-500/10 text-orange-600 border border-orange-500/20' },
    partially_returned: { label: 'Partial Return',   cls: 'bg-orange-500/10 text-orange-600 border border-orange-500/20' },
  };

  return (
    <div className="space-y-5">
      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Orders', value: (data?.summary?.total ?? 0).toLocaleString(), icon: Truck, color: 'text-primary' },
          { label: 'Drafts', value: drafts, icon: Pencil, color: 'text-amber-500' },
          { label: 'Pending', value: pending, icon: AlertCircle, color: 'text-blue-500' },
          { label: 'Total Spend', value: fmt(totalSpend), icon: DollarSign, color: 'text-emerald-500' },
        ].map((s, i) => (
          <div key={i} className="glass-card rounded-2xl p-4 border-border/40 flex items-center justify-between">
            <div>
              <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1">{s.label}</p>
              <h3 className="text-lg font-black tracking-tighter">{s.value}</h3>
            </div>
            <div className="w-9 h-9 rounded-xl bg-muted/50 border border-border/50 flex items-center justify-center">
              <s.icon className={cn('w-4 h-4', s.color)} />
            </div>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search PO number, supplier…"
            className="w-full pl-10 pr-4 h-9 rounded-xl border border-border/60 bg-card/80 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
          />
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-2 rounded-xl flex-shrink-0">
          <RefreshCcw className={cn('w-3.5 h-3.5', isRefetching && 'animate-spin')} />
          Refresh
        </Button>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="glass-card rounded-3xl p-6 border-border/40">
          <SkeletonTable rows={6} cols={5} />
        </div>
      ) : purchases.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 rounded-3xl border-2 border-dashed border-border/40 text-center">
          <Receipt className="w-10 h-10 text-muted-foreground/30 mb-3" />
          <p className="text-sm font-bold text-muted-foreground">
            {search ? `No purchases match "${search}"` : 'No purchase orders yet'}
          </p>
        </div>
      ) : (
        <div className="glass-card rounded-3xl border border-border/40 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/40 bg-muted/20">
                  <th className="text-left px-4 py-3 text-[10px] font-black text-muted-foreground uppercase tracking-widest">PO / Date</th>
                  <th className="text-left px-4 py-3 text-[10px] font-black text-muted-foreground uppercase tracking-widest">Supplier</th>
                  <th className="text-center px-4 py-3 text-[10px] font-black text-muted-foreground uppercase tracking-widest">Items</th>
                  <th className="text-right px-4 py-3 text-[10px] font-black text-muted-foreground uppercase tracking-widest">Gross</th>
                  <th className="text-right px-4 py-3 text-[10px] font-black text-muted-foreground uppercase tracking-widest">Discount</th>
                  <th className="text-right px-4 py-3 text-[10px] font-black text-muted-foreground uppercase tracking-widest">Net Total</th>
                  <th className="text-center px-4 py-3 text-[10px] font-black text-muted-foreground uppercase tracking-widest">Status</th>
                  <th className="text-right px-4 py-3 text-[10px] font-black text-muted-foreground uppercase tracking-widest">Actions</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((p, i) => {
                  const supplier = (p as unknown as { supplier?: { name: string; phone?: string } }).supplier;
                  const itemCount = p.items?.length ?? 0;
                  const cfg = statusCfg[p.status];
                  return (
                    <tr
                      key={p.uuid}
                      className={cn(
                        'border-b border-border/30 transition-colors hover:bg-muted/20',
                        i % 2 === 0 ? '' : 'bg-muted/5',
                      )}
                    >
                      {/* PO / Date */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/20 flex-shrink-0">
                            <Package className="w-3.5 h-3.5 text-primary" />
                          </div>
                          <div>
                            <p className="font-bold font-mono text-xs">{p.purchase_no}</p>
                            <p className="text-[10px] text-muted-foreground">{fmtDate(p.purchased_at)}</p>
                          </div>
                        </div>
                      </td>

                      {/* Supplier */}
                      <td className="px-4 py-3">
                        {supplier ? (
                          <div>
                            <p className="font-bold text-xs">{supplier.name}</p>
                            {supplier.phone && (
                              <p className="text-[10px] text-muted-foreground">{supplier.phone}</p>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted-foreground text-xs">—</span>
                        )}
                      </td>

                      {/* Items count */}
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-muted/40 text-xs font-bold">
                          {itemCount}
                        </span>
                      </td>

                      {/* Gross */}
                      <td className="px-4 py-3 text-right">
                        <span className="text-xs font-bold">{fmt(Number(p.gross_amount))}</span>
                      </td>

                      {/* Discount */}
                      <td className="px-4 py-3 text-right">
                        <span className="text-xs font-bold text-amber-500">
                          {Number(p.total_discount) > 0 ? `− ${fmt(Number(p.total_discount))}` : '—'}
                        </span>
                      </td>

                      {/* Net Total */}
                      <td className="px-4 py-3 text-right">
                        <span className="text-sm font-black text-primary">{fmt(Number(p.total_amount))}</span>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3 text-center">
                        <span className={cn('text-[10px] font-bold px-2 py-1 rounded-full', cfg?.cls ?? 'bg-muted/30 text-muted-foreground')}>
                          {cfg?.label ?? p.status}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* View details */}
                          <button
                            onClick={() => setViewUuid(p.uuid)}
                            title="View details"
                            className="w-7 h-7 rounded-lg bg-muted/40 flex items-center justify-center hover:bg-primary/10 hover:text-primary transition-all"
                          >
                            <Search className="w-3 h-3" />
                          </button>

                          {/* Continue draft */}
                          {p.status === 'draft' && (
                            <button
                              onClick={() => onLoadDraft(p.uuid)}
                              title="Continue draft"
                              className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center hover:bg-amber-500/20 transition-all"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          )}

                          {/* Receive */}
                          {p.status === 'ordered' && (
                            <button
                              onClick={() => receive.mutate(p.uuid, {
                                onSuccess: () => toast.success(`${p.purchase_no} marked as received`),
                              })}
                              title="Mark as received"
                              disabled={receive.isPending}
                              className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center hover:bg-emerald-500/20 transition-all disabled:opacity-50"
                            >
                              {receive.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                            </button>
                          )}

                          {/* Cancel */}
                          {(p.status === 'ordered' || p.status === 'draft') && (
                            <button
                              onClick={() => cancel.mutate(p.uuid, {
                                onSuccess: () => toast.success(`${p.purchase_no} cancelled`),
                              })}
                              title="Cancel purchase"
                              disabled={cancel.isPending}
                              className="w-7 h-7 rounded-lg bg-destructive/10 text-destructive flex items-center justify-center hover:bg-destructive/20 transition-all disabled:opacity-50"
                            >
                              {cancel.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <XCircle className="w-3 h-3" />}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={page} limit={20} total={data?.meta?.total ?? 0} onPage={setPage} />
        </div>
      )}

      {/* Detail drawer */}
      {viewUuid && (
        <PurchaseDetailModal
          uuid={viewUuid}
          onClose={() => setViewUuid(null)}
          onLoadDraft={(uuid) => { onLoadDraft(uuid); setViewUuid(null); }}
          onReceive={(uuid) => receive.mutate(uuid, {
            onSuccess: () => { toast.success('Marked as received'); setViewUuid(null); },
          })}
          onCancel={(uuid) => cancel.mutate(uuid, {
            onSuccess: () => { toast.success('Purchase cancelled'); setViewUuid(null); },
          })}
          receivePending={receive.isPending}
          cancelPending={cancel.isPending}
        />
      )}
    </div>
  );
}

// ─── Order summary sidebar ────────────────────────────────────────────────────

function OrderSummary({
  supplier,
  cart,
  step,
  mode,
}: {
  supplier: Supplier | null;
  cart: CartItem[];
  step: WizardStep;
  mode: PaymentMode;
}) {
  const gross = cart.reduce(
    (s, c) => s + c.quantity * c.purchase_price - (c.discount_per_item || 0),
    0,
  );

  return (
    <div className="glass-card rounded-3xl border-border/40 p-5 flex flex-col gap-4 sticky top-24">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
          <ShoppingBag className="w-4 h-4 text-primary" />
        </div>
        <h3 className="text-xs font-black uppercase tracking-widest">Order Summary</h3>
      </div>

      {supplier ? (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-muted/30 border border-border/30">
          <Truck className="w-4 h-4 text-primary flex-shrink-0" />
          <p className="text-xs font-bold truncate">{supplier.name}</p>
        </div>
      ) : (
        <div className="p-3 rounded-xl bg-muted/20 border border-dashed border-border/40 text-[10px] text-muted-foreground text-center">
          No supplier selected
        </div>
      )}

      {cart.length > 0 ? (
        <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
          {cart.map((item, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              <span className="w-5 h-5 rounded bg-muted/40 flex items-center justify-center text-[10px] font-bold flex-shrink-0">
                {i + 1}
              </span>
              <span className="flex-1 truncate font-medium">{item.product.name}</span>
              {item.price_code && (
                <span className="font-mono text-[9px] font-black text-primary/70 tracking-wider shrink-0">
                  {item.price_code}
                </span>
              )}
              <span className="font-bold text-primary flex-shrink-0">
                {fmt(item.quantity * item.purchase_price - (item.discount_per_item || 0))}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="py-4 text-center text-[10px] text-muted-foreground">
          No items added yet
        </div>
      )}

      <div className="pt-3 border-t border-border/40 space-y-1">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{cart.length} item(s)</span>
          <span>{cart.reduce((s, c) => s + c.quantity, 0)} units</span>
        </div>
        <div className="flex justify-between text-base font-black">
          <span>Total</span>
          <span className="text-primary">{fmt(gross)}</span>
        </div>
      </div>

      {step >= 3 && (
        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-muted/30 border border-border/30 text-[10px] text-muted-foreground font-bold">
          <CreditCard className="w-3.5 h-3.5" />
          {mode === 'cash' && 'Cash payment'}
          {mode === 'credit' && 'Credit (payable)'}
          {mode === 'cheque' && 'Cheque payment'}
          {mode === 'bank' && 'Bank transfer'}
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function PurchasesPage() {
  const [tab, setTab] = useState<Tab>('new');
  const [step, setStep] = useState<WizardStep>(1);
  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [payMode, setPayMode] = useState<PaymentMode>('cash');
  const [payDetails, setPayDetails] = useState<PaymentDetails>({});
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [loadingDraft, setLoadingDraft] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [lastPO, setLastPO] = useState<{ purchase_no: string; total: number; isDraft?: boolean } | null>(null);
  /** UUID of a draft that was loaded into the wizard — skip createPurchase on confirm */
  const [editingDraftUuid, setEditingDraftUuid] = useState<string | null>(null);
  const qc = useQueryClient();

  const gross = cart.reduce(
    (s, c) => s + c.quantity * c.purchase_price - (c.discount_per_item || 0),
    0,
  );

  // ── Validation per step ──
  const canNext = (): boolean => {
    if (step === 1) return !!supplier;
    if (step === 2) return cart.length > 0;
    if (step === 3) {
      if (payMode === 'cash') return !!(payDetails.cash_reason?.trim());
      if (payMode === 'credit') {
        const paid = Number(payDetails.paid_now) || 0;
        return !!payDetails.due_date && paid < gross &&
          !(paid > 0 && payDetails.paid_now_method === 'bank' && !payDetails.paid_now_bank_uuid);
      }
      if (payMode === 'cheque')
        return !!(payDetails.cheque_no?.trim() && payDetails.cheque_bank_uuid);
      if (payMode === 'bank')
        return !!(payDetails.bank_uuid && payDetails.bank_reason?.trim());
    }
    return true;
  };

  const errorMsg = (): string | null => {
    if (step === 1 && !supplier) return 'Please select or onboard a supplier';
    if (step === 2 && cart.length === 0) return 'Add at least one product';
    if (step === 3) {
      if (payMode === 'cash' && !payDetails.cash_reason?.trim())
        return 'Enter a reason for the cash payment';
      if (payMode === 'credit' && !payDetails.due_date)
        return 'Select a due date for credit payment';
      if (payMode === 'credit' && (Number(payDetails.paid_now) || 0) >= gross)
        return 'The amount paid now covers the whole bill: choose Cash or Bank';
      if (payMode === 'credit' && Number(payDetails.paid_now) > 0 && payDetails.paid_now_method === 'bank' && !payDetails.paid_now_bank_uuid)
        return 'Select the bank account for the amount paid now';
      if (payMode === 'cheque') {
        if (!payDetails.cheque_no?.trim()) return 'Enter the cheque number';
        if (!payDetails.cheque_bank_uuid) return 'Select a bank account';
      }
      if (payMode === 'bank') {
        if (!payDetails.bank_uuid) return 'Select a bank account';
        if (!payDetails.bank_reason?.trim()) return 'Enter a reason for the bank transfer';
      }
    }
    return null;
  };

  const handleNext = () => {
    const err = errorMsg();
    if (err) { toast.error(err); return; }
    setStep((s) => (s < 4 ? ((s + 1) as WizardStep) : s));
  };

  const handleBack = () => setStep((s) => (s > 1 ? ((s - 1) as WizardStep) : s));

  const reset = () => {
    setStep(1);
    setSupplier(null);
    setCart([]);
    setPayMode('cash');
    setPayDetails({});
    setEditingDraftUuid(null);
  };

  /** Load a draft purchase back into the wizard */
  const loadDraft = async (purchaseUuid: string) => {
    setLoadingDraft(true);
    try {
      const purchase = await purchaseService.getPurchase(purchaseUuid);
      // Populate supplier
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sup = (purchase as any).supplier as Supplier | undefined;
      if (sup) setSupplier(sup);

      // Populate cart from items
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const items = (purchase as any).items as any[];
      if (items?.length) {
        const cartItems: CartItem[] = items
          .map((item) => {
            const product = item.product as Product | undefined;
            if (!product) return null;
            const pp = parseFloat(item.purchase_price) || 0;
            return {
              product,
              quantity: parseFloat(item.quantity) || 0,
              purchase_price: pp,
              price_code: item.price_code || encodePriceCode(pp),
              selling_price: parseFloat(item.selling_price) || 0,
              min_price: parseFloat(item.min_price) || 0,
              last_price: parseFloat(item.last_price) || 0,
              discount_per_item: parseFloat(item.discount_per_item) || 0,
              expiry_date: item.expiry_date || '',
            } as CartItem;
          })
          .filter(Boolean) as CartItem[];
        setCart(cartItems);
      }

      setEditingDraftUuid(purchaseUuid);
      setTab('new');
      setStep(sup ? 2 : 1);
      toast.success(`Draft ${purchase.purchase_no} loaded — review and confirm`);
    } catch {
      toast.error('Failed to load draft. Please try again.');
    } finally {
      setLoadingDraft(false);
    }
  };

  // ── Confirm ── (fully atomic: create if new → complete with payment in one DB transaction)
  const handleConfirm = async () => {
    if (!supplier) return;
    setSubmitting(true);

    try {
      // Step 1: Get or create the purchase record
      let purchaseUuid = editingDraftUuid;
      let purchaseNo = '';

      if (!purchaseUuid) {
        // Fresh purchase — create now with 'ordered' status
        const purchase = await purchaseService.createPurchase({
          supplier_uuid: supplier.uuid,
          purchased_at: new Date().toISOString(),
          items: cart.map((c) => ({
            stock_uuid: c.product.uuid,
            quantity: c.quantity,
            purchase_price: c.purchase_price,
            price_code: c.price_code || encodePriceCode(c.purchase_price),
            selling_price: c.selling_price,
            min_price: c.min_price || 0,
            discount_per_item: c.discount_per_item || 0,
            expiry_date: c.expiry_date || null,
            installment_plan: c.installment_plan ?? undefined,
          })),
        });
        purchaseUuid = purchase.uuid;
        purchaseNo = purchase.purchase_no;
      }

      // Step 2: Complete atomically — receive stock + record payment in ONE backend transaction
      const paymentPayload = (() => {
        if (payMode === 'cash') return {
          payment_type: 'cash' as const,
          amount: gross,
          reason: payDetails.cash_reason || `Cash payment`,
        };
        if (payMode === 'bank') return {
          payment_type: 'bank' as const,
          amount: gross,
          bank_uuid: payDetails.bank_uuid!,
          reason: payDetails.bank_reason || `Bank transfer`,
        };
        if (payMode === 'credit') return {
          payment_type: 'credit' as const,
          amount: gross,
          due_date: payDetails.due_date!,
          ...(Number(payDetails.paid_now) > 0
            ? {
                paid_now: Number(payDetails.paid_now),
                paid_now_method: payDetails.paid_now_method ?? 'cash',
                ...(payDetails.paid_now_method === 'bank' ? { bank_uuid: payDetails.paid_now_bank_uuid } : {}),
              }
            : {}),
        };
        // cheque
        return {
          payment_type: 'cheque' as const,
          amount: gross,
          bank_uuid: payDetails.cheque_bank_uuid!,
          cheque_no: payDetails.cheque_no!,
          issued_date: payDetails.cheque_issued_date || today(),
          due_date: payDetails.cheque_due_date || undefined,
          reason: payDetails.cheque_reason || `Cheque payment`,
        };
      })();

      const result = await purchaseService.completePurchase(purchaseUuid!, paymentPayload);
      setLastPO({ purchase_no: purchaseNo || result.purchase_no, total: gross });
      setShowSuccess(true);
      reset();
      qc.invalidateQueries({ queryKey: ['purchases'] });
      qc.invalidateQueries({ queryKey: ['inventory'] });
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to process purchase. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Save as draft ── (create purchase with status=draft — skips receive + payment)
  const handleSaveDraft = async () => {
    if (!supplier) return;
    if (cart.length === 0) { toast.error('Add at least one product before saving a draft'); return; }

    // If already editing a saved draft, just notify — no duplicate creation
    if (editingDraftUuid) {
      toast.success('This order is already saved as a draft. Continue editing or confirm when ready.');
      return;
    }

    setSavingDraft(true);
    try {
      const purchase = await purchaseService.createPurchase({
        supplier_uuid: supplier.uuid,
        purchased_at: new Date().toISOString(),
        status: 'draft',
        items: cart.map((c) => ({
          stock_uuid: c.product.uuid,
          quantity: c.quantity,
          purchase_price: c.purchase_price,
          selling_price: c.selling_price,
          min_price: c.min_price || 0,
          discount_per_item: c.discount_per_item || 0,
          expiry_date: c.expiry_date || null,
        })),
      });
      setLastPO({ purchase_no: purchase.purchase_no, total: gross, isDraft: true });
      setShowSuccess(true);
      reset();
      qc.invalidateQueries({ queryKey: ['purchases'] });
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message ?? 'Failed to save draft.');
    } finally {
      setSavingDraft(false);
    }
  };

  const TABS: { key: Tab; label: string; icon: typeof PlusCircle }[] = [
    { key: 'new', label: 'New Purchase', icon: PlusCircle },
    { key: 'history', label: 'Purchase History', icon: List },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Procurement Hub"
        description="Create guided purchase orders, update inventory, and record payments."
      />

      {/* Tab bar */}
      <div className="flex items-center gap-6 border-b border-border/40 mb-8">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              'flex items-center gap-2 py-3 px-1 text-xs font-bold transition-all relative uppercase tracking-widest',
              tab === t.key ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <t.icon className={cn('w-3.5 h-3.5', tab === t.key ? 'text-primary' : 'text-muted-foreground')} />
            {t.label}
            {tab === t.key && (
              <motion.div
                layoutId="purchaseTab"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-full"
              />
            )}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {tab === 'history' ? (
          <motion.div
            key="history"
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
          >
            <HistoryTab onLoadDraft={loadDraft} />
          </motion.div>
        ) : (
          <motion.div
            key="new"
            initial={{ opacity: 0, scale: 0.99 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
          >
            {/* Wizard layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left — wizard */}
              <div className="lg:col-span-8">
                <div className="glass-card rounded-3xl border border-border/40 p-6 space-y-6">
                  {/* Draft loading overlay */}
                  {loadingDraft && (
                    <div className="flex items-center gap-3 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-700 text-sm font-bold">
                      <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
                      Loading draft order…
                    </div>
                  )}
                  {/* Editing draft banner */}
                  {editingDraftUuid && !loadingDraft && (
                    <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                      <div className="flex items-center gap-2 text-amber-700 text-sm font-bold">
                        <Pencil className="w-4 h-4 flex-shrink-0" />
                        Continuing saved draft — confirm when ready
                      </div>
                      <button
                        onClick={reset}
                        className="text-[10px] font-bold text-amber-600 hover:text-amber-800 transition-colors"
                      >
                        Start fresh instead
                      </button>
                    </div>
                  )}
                  <StepBar step={step} />

                  <AnimatePresence mode="wait">
                    {step === 1 && (
                      <motion.div
                        key="step1"
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -20 }}
                      >
                        <SupplierStep supplier={supplier} onSelect={(s) => setSupplier(s)} />
                      </motion.div>
                    )}
                    {step === 2 && (
                      <motion.div
                        key="step2"
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -20 }}
                      >
                        <ItemsStep cart={cart} onChange={setCart} />
                      </motion.div>
                    )}
                    {step === 3 && (
                      <motion.div
                        key="step3"
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -20 }}
                      >
                        <PaymentStep
                          mode={payMode}
                          onMode={setPayMode}
                          details={payDetails}
                          onDetails={setPayDetails}
                          totalAmount={gross}
                          supplierUuid={supplier?.uuid ?? ''}
                        />
                      </motion.div>
                    )}
                    {step === 4 && supplier && (
                      <motion.div
                        key="step4"
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -20 }}
                      >
                        <ReviewStep
                          supplier={supplier}
                          cart={cart}
                          mode={payMode}
                          details={payDetails}
                          grossTotal={gross}
                          totalDiscount={0}
                          netTotal={gross}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Nav buttons */}
                  <div className="flex gap-3 pt-2 border-t border-border/30">
                    <Button
                      variant="outline"
                      onClick={handleBack}
                      disabled={step === 1}
                      className="gap-2 rounded-xl"
                    >
                      <ChevronLeft className="w-4 h-4" /> Back
                    </Button>

                    {/* Draft button — available from step 2 when there are items */}
                    {step >= 2 && cart.length > 0 && supplier && (
                      <Button
                        variant="outline"
                        onClick={handleSaveDraft}
                        disabled={savingDraft || submitting}
                        className="gap-2 rounded-xl text-amber-600 border-amber-500/30 hover:bg-amber-500/10"
                      >
                        {savingDraft ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <History className="w-3.5 h-3.5" />
                        )}
                        Save Draft
                      </Button>
                    )}

                    <div className="flex-1" />
                    {step < 4 ? (
                      <Button
                        onClick={handleNext}
                        disabled={!canNext()}
                        className="gap-2 rounded-xl px-6"
                      >
                        Next <ChevronRight className="w-4 h-4" />
                      </Button>
                    ) : (
                      <Button
                        onClick={handleConfirm}
                        disabled={submitting || savingDraft}
                        className="gap-2 rounded-xl px-8 shadow-xl shadow-primary/25"
                      >
                        {submitting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        Confirm Purchase · {fmt(gross)}
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Right — order summary */}
              <div className="lg:col-span-4">
                <OrderSummary supplier={supplier} cart={cart} step={step} mode={payMode} />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Success modal */}
      <Modal
        open={showSuccess}
        onClose={() => setShowSuccess(false)}
        title={lastPO?.isDraft ? 'Draft Saved' : 'Purchase Completed'}
        size="sm"
      >
        {lastPO && (
          <div className="space-y-6">
            <div className="text-center py-4">
              <div
                className={cn(
                  'w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4',
                  lastPO.isDraft ? 'bg-amber-500/10' : 'bg-emerald-500/10',
                )}
              >
                <div
                  className={cn(
                    'w-14 h-14 rounded-full flex items-center justify-center',
                    lastPO.isDraft ? 'bg-amber-500' : 'bg-emerald-500',
                  )}
                >
                  {lastPO.isDraft ? (
                    <History className="w-8 h-8 text-white" />
                  ) : (
                    <CheckCircle2 className="w-8 h-8 text-white" />
                  )}
                </div>
              </div>
              <h2 className="text-2xl font-bold">
                {lastPO.isDraft ? 'Draft Saved!' : 'Purchase Complete!'}
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                {lastPO.isDraft
                  ? 'Order saved. You can receive it and record payment later from History.'
                  : 'Stock updated · Payment recorded · Analytics refreshed'}
              </p>
            </div>

            <div className="bg-muted/40 rounded-3xl p-6 border border-border/40 space-y-4">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground font-bold uppercase tracking-widest text-[10px]">
                  PO Number
                </span>
                <span className="font-bold font-mono bg-card px-2 py-1 rounded-lg border border-border/40">
                  {lastPO.purchase_no}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground font-bold uppercase tracking-widest text-[10px]">
                  {lastPO.isDraft ? 'Order Value' : 'Total Paid'}
                </span>
                <span className="font-bold text-lg text-primary">{fmt(lastPO.total)}</span>
              </div>
              {lastPO.isDraft && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground font-bold uppercase tracking-widest text-[10px]">
                    Status
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
                    Ordered — Pending Receipt
                  </span>
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1 py-6 rounded-2xl font-bold"
                onClick={() => setShowSuccess(false)}
              >
                Done
              </Button>
              <Button
                className="flex-1 py-6 rounded-2xl font-bold gap-2"
                onClick={() => {
                  setShowSuccess(false);
                  setTab('history');
                }}
              >
                <History className="w-4 h-4" /> View History
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </PageContainer>
  );
}
