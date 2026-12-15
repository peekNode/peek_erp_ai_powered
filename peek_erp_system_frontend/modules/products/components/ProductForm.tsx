'use client';

import React, { useState, useEffect } from 'react';
import {
  Plus,
  X,
  Loader2,
  Tag,
  Layers,
  Boxes,
  Check,
} from 'lucide-react';
import { useCategories, useBrands, useSubcategories, useCreateCategory, useCreateBrand, useCreateSubcategory } from '@/hooks/useProducts';
import { Product, CreateProductDTO, UpdateProductDTO } from '@/types/inventory.types';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';
import { SearchableSelect } from '@/components/ui/SearchableSelect';

// ─── Shared Input Styles ─────────────────────────────────────────────────────
const inputCls =
  'w-full h-9 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all placeholder:text-muted-foreground/50';
const selectCls =
  'w-full h-9 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all';

function FieldLabel({ children, required }: { children: React.ReactNode; required?: boolean }) {
  return (
    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
      {children}
      {required && <span className="text-destructive ml-0.5">*</span>}
    </label>
  );
}

function FieldError({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <p className="text-xs text-destructive mt-1">{msg}</p>;
}

// ─── Inline Quick-Create Panel ────────────────────────────────────────────────
interface QuickCreatePanelProps {
  title: string;
  icon: React.ElementType;
  onClose: () => void;
  children: React.ReactNode;
}

function QuickCreatePanel({ title, icon: Icon, onClose, children }: QuickCreatePanelProps) {
  return (
    <div className="mt-2 rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-primary/15 flex items-center justify-center">
            <Icon className="w-3.5 h-3.5 text-primary" />
          </div>
          <span className="text-xs font-bold text-primary uppercase tracking-wider">{title}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg hover:bg-primary/10 text-muted-foreground hover:text-foreground transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      {children}
    </div>
  );
}

// ─── Quick Create: Category ───────────────────────────────────────────────────
interface QuickCreateCategoryProps {
  onCreated: (uuid: string) => void;
  onClose: () => void;
}

function QuickCreateCategory({ onCreated, onClose }: QuickCreateCategoryProps) {
  const [name, setName] = useState('');
  const mutation = useCreateCategory();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { toast.error('Name is required'); return; }
    mutation.mutate(
      { name: name.trim() },
      {
        onSuccess: (created) => {
          onCreated(created.uuid);
          onClose();
        },
      },
    );
  };

  return (
    <QuickCreatePanel title="New Category" icon={Layers} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="flex-1 space-y-1">
          <FieldLabel required>Name</FieldLabel>
          <input
            className={inputCls}
            placeholder="e.g. Electronics"
            value={name}
            onChange={e => setName(e.target.value)}
            maxLength={150}
            autoFocus
          />
        </div>
        <div className="flex items-end gap-2 pb-0.5">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted transition-all">Cancel</button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-bold hover:bg-primary/90 disabled:opacity-50 transition-all"
          >
            {mutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
            Create
          </button>
        </div>
      </form>
    </QuickCreatePanel>
  );
}

// ─── Quick Create: Brand ──────────────────────────────────────────────────────
interface QuickCreateBrandProps {
  onCreated: (uuid: string) => void;
  onClose: () => void;
}

function QuickCreateBrand({ onCreated, onClose }: QuickCreateBrandProps) {
  const [name, setName] = useState('');
  const mutation = useCreateBrand();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { toast.error('Name is required'); return; }
    mutation.mutate(
      { name: name.trim() },
      {
        onSuccess: (created) => {
          onCreated(created.uuid);
          onClose();
        },
      },
    );
  };

  return (
    <QuickCreatePanel title="New Brand" icon={Tag} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="flex-1 space-y-1">
          <FieldLabel required>Name</FieldLabel>
          <input
            className={inputCls}
            placeholder="e.g. Apple Inc."
            value={name}
            onChange={e => setName(e.target.value)}
            maxLength={150}
            autoFocus
          />
        </div>
        <div className="flex items-end gap-2 pb-0.5">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted transition-all">Cancel</button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-bold hover:bg-primary/90 disabled:opacity-50 transition-all"
          >
            {mutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
            Create
          </button>
        </div>
      </form>
    </QuickCreatePanel>
  );
}

// ─── Quick Create: Subcategory ────────────────────────────────────────────────
interface QuickCreateSubcategoryProps {
  selectedCategoryUuid: string;
  onCreated: (uuid: string) => void;
  onClose: () => void;
}

function QuickCreateSubcategory({ selectedCategoryUuid, onCreated, onClose }: QuickCreateSubcategoryProps) {
  const { data: categories = [] } = useCategories();
  const [name, setName] = useState('');
  const [categoryUuid, setCategoryUuid] = useState(selectedCategoryUuid || '');
  const mutation = useCreateSubcategory();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !categoryUuid) { toast.error('Name and category are required'); return; }
    mutation.mutate(
      { category_uuid: categoryUuid, name: name.trim() },
      {
        onSuccess: (created) => {
          onCreated(created.uuid);
          onClose();
        },
      },
    );
  };

  const categoryOptions = categories.map(c => ({ value: c.uuid, label: c.name, meta: c.categoryCode }));

  return (
    <QuickCreatePanel title="New Subcategory" icon={Boxes} onClose={onClose}>
      <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <FieldLabel required>Name</FieldLabel>
          <input
            className={inputCls}
            placeholder="e.g. Smartphones"
            value={name}
            onChange={e => setName(e.target.value)}
            maxLength={150}
            autoFocus
          />
        </div>
        <div className="space-y-1">
          <FieldLabel required>Parent Category</FieldLabel>
          <SearchableSelect
            options={categoryOptions}
            value={categoryUuid}
            onChange={setCategoryUuid}
            placeholder="Select category…"
            searchPlaceholder="Search categories…"
          />
        </div>
        <div className="col-span-2 flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted transition-all">Cancel</button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-bold hover:bg-primary/90 disabled:opacity-50 transition-all"
          >
            {mutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
            Create
          </button>
        </div>
      </form>
    </QuickCreatePanel>
  );
}

// ─── Section Heading ──────────────────────────────────────────────────────────
function SectionHeading({ icon: Icon, label }: { icon: React.ElementType; label: string }) {
  return (
    <div className="flex items-center gap-2 pt-1">
      <Icon className="w-3.5 h-3.5 text-primary/70" />
      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{label}</p>
      <div className="flex-1 border-t border-border/50" />
    </div>
  );
}

// ─── Toggle Switch ────────────────────────────────────────────────────────────
function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center gap-3 cursor-pointer group">
      <div
        className={cn(
          'w-9 h-5 rounded-full transition-colors relative shrink-0',
          checked ? 'bg-primary' : 'bg-muted-foreground/25',
        )}
        onClick={() => onChange(!checked)}
      >
        <div className={cn(
          'absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform',
          checked ? 'translate-x-4' : 'translate-x-0',
        )} />
      </div>
      <span className="text-sm font-medium">{label}</span>
    </label>
  );
}

// ─── Product Form ─────────────────────────────────────────────────────────────
export interface ProductFormData extends CreateProductDTO {}

interface ProductFormProps {
  initialData?: Product | null;
  onSubmit: (data: CreateProductDTO | UpdateProductDTO) => void;
  isLoading?: boolean;
  onCancel?: () => void;
}

type QuickCreateType = 'category' | 'brand' | 'subcategory' | null;

export function ProductForm({ initialData, onSubmit, isLoading, onCancel }: ProductFormProps) {
  const { data: categories = [] } = useCategories();
  const { data: brands = [] } = useBrands();
  const { data: subcategories = [] } = useSubcategories();

  const [quickCreate, setQuickCreate] = useState<QuickCreateType>(null);

  const [form, setForm] = useState({
    name: '',
    unit: 'pcs',
    category_uuid: '',
    sub_category_uuid: '',
    brand_uuid: '',
    sku: '',
    barcode: '',
    description: '',
    is_expiry_enabled: false,
    is_warranty_enabled: false,
    is_installment_enabled: false,
    expiry_alert_days: 0,
    low_stock_threshold: 10,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (initialData) {
      setForm({
        name: initialData.name || '',
        unit: initialData.unit || 'pcs',
        category_uuid: initialData.categoryUuid || '',
        sub_category_uuid: initialData.subCategoryUuid || '',
        brand_uuid: initialData.brandUuid || '',
        sku: initialData.sku || '',
        barcode: initialData.barcode || '',
        description: initialData.description || '',
        is_expiry_enabled: initialData.isExpiryEnabled || false,
        is_warranty_enabled: initialData.isWarrantyEnabled || false,
        is_installment_enabled: initialData.isInstallmentEnabled || false,
        expiry_alert_days: initialData.expiryAlertDays || 0,
        low_stock_threshold: initialData.lowStockThreshold ?? 10,
      });
    }
  }, [initialData]);

  const set = (field: string, value: string | boolean | number) =>
    setForm(prev => ({ ...prev, [field]: value }));

  const filteredSubcategories = form.category_uuid
    ? subcategories.filter(s => s.categoryUuid === form.category_uuid)
    : subcategories;

  const categoryOptions = categories.map(c => ({ value: c.uuid, label: c.name, meta: c.categoryCode }));
  const subcategoryOptions = filteredSubcategories.map(s => ({ value: s.uuid, label: s.name, meta: s.subCategoryCode }));
  const brandOptions = brands.map(b => ({ value: b.uuid, label: b.name, meta: b.brandCode }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = 'Product name is required';
    if (!form.unit.trim()) e.unit = 'Unit is required';
    if (!form.category_uuid) e.category_uuid = 'Category is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    const payload: CreateProductDTO = {
      name: form.name.trim(),
      unit: form.unit.trim(),
      category_uuid: form.category_uuid,
      sub_category_uuid: form.sub_category_uuid || undefined,
      brand_uuid: form.brand_uuid || undefined,
      sku: form.sku.trim() || undefined,
      barcode: form.barcode.trim() || undefined,
      description: form.description.trim() || undefined,
      is_expiry_enabled: form.is_expiry_enabled,
      is_warranty_enabled: form.is_warranty_enabled,
      is_installment_enabled: form.is_installment_enabled,
      expiry_alert_days: form.expiry_alert_days,
      low_stock_threshold: form.low_stock_threshold,
    };
    onSubmit(payload);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">

      {/* ── Identity ── */}
      <SectionHeading icon={Boxes} label="Product Identity" />

      {/* Read-only code badge when editing */}
      {initialData?.productCode && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/40 border border-border/50 w-fit">
          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Code</span>
          <span className="text-sm font-mono font-semibold">{initialData.productCode}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2 space-y-1.5">
          <FieldLabel required>Product Name</FieldLabel>
          <input
            className={inputCls}
            placeholder="e.g. iPhone 15 Pro 256GB"
            value={form.name}
            onChange={e => set('name', e.target.value)}
            maxLength={150}
          />
          <FieldError msg={errors.name} />
        </div>

        <div className="space-y-1.5">
          <FieldLabel required>Unit of Measure</FieldLabel>
          <select className={selectCls} value={form.unit} onChange={e => set('unit', e.target.value)}>
            {['pcs', 'kg', 'g', 'litre', 'ml', 'box', 'pack', 'pair', 'set', 'roll', 'sheet', 'metre'].map(u => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
          <FieldError msg={errors.unit} />
        </div>

        <div className="space-y-1.5">
          <FieldLabel>SKU</FieldLabel>
          <input
            className={inputCls}
            placeholder="e.g. APPL-IPH-15P"
            value={form.sku}
            onChange={e => set('sku', e.target.value)}
            maxLength={50}
          />
        </div>

        <div className="col-span-2 space-y-1.5">
          <FieldLabel>Barcode</FieldLabel>
          <input
            className={inputCls}
            placeholder="Scan or type barcode"
            value={form.barcode}
            onChange={e => set('barcode', e.target.value)}
            maxLength={50}
          />
        </div>
      </div>

      {/* ── Classification ── */}
      <SectionHeading icon={Layers} label="Classification" />

      {/* Category */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <FieldLabel required>Category</FieldLabel>
          <button
            type="button"
            onClick={() => setQuickCreate(quickCreate === 'category' ? null : 'category')}
            className={cn(
              'inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg transition-all',
              quickCreate === 'category'
                ? 'bg-primary/15 text-primary'
                : 'text-muted-foreground hover:text-primary hover:bg-primary/10',
            )}
          >
            <Plus className="w-3 h-3" />
            New Category
          </button>
        </div>
        <SearchableSelect
          options={categoryOptions}
          value={form.category_uuid}
          onChange={v => { set('category_uuid', v); set('sub_category_uuid', ''); }}
          placeholder="Select category…"
          searchPlaceholder="Search categories…"
          clearable
        />
        <FieldError msg={errors.category_uuid} />
        {quickCreate === 'category' && (
          <QuickCreateCategory
            onCreated={uuid => { set('category_uuid', uuid); }}
            onClose={() => setQuickCreate(null)}
          />
        )}
      </div>

      {/* Subcategory */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <FieldLabel>Sub-category <span className="text-muted-foreground font-normal normal-case">(optional)</span></FieldLabel>
          <button
            type="button"
            onClick={() => setQuickCreate(quickCreate === 'subcategory' ? null : 'subcategory')}
            className={cn(
              'inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg transition-all',
              quickCreate === 'subcategory'
                ? 'bg-primary/15 text-primary'
                : 'text-muted-foreground hover:text-primary hover:bg-primary/10',
            )}
          >
            <Plus className="w-3 h-3" />
            New Sub-category
          </button>
        </div>
        <SearchableSelect
          options={subcategoryOptions}
          value={form.sub_category_uuid}
          onChange={v => set('sub_category_uuid', v)}
          placeholder={form.category_uuid ? 'Select sub-category…' : 'Select a category first…'}
          searchPlaceholder="Search sub-categories…"
          emptyMessage={form.category_uuid ? 'No sub-categories found' : 'Select a category first'}
          disabled={!form.category_uuid}
          clearable
        />
        {quickCreate === 'subcategory' && (
          <QuickCreateSubcategory
            selectedCategoryUuid={form.category_uuid}
            onCreated={uuid => { set('sub_category_uuid', uuid); }}
            onClose={() => setQuickCreate(null)}
          />
        )}
      </div>

      {/* Brand */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <FieldLabel>Brand <span className="text-muted-foreground font-normal normal-case">(optional)</span></FieldLabel>
          <button
            type="button"
            onClick={() => setQuickCreate(quickCreate === 'brand' ? null : 'brand')}
            className={cn(
              'inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg transition-all',
              quickCreate === 'brand'
                ? 'bg-primary/15 text-primary'
                : 'text-muted-foreground hover:text-primary hover:bg-primary/10',
            )}
          >
            <Plus className="w-3 h-3" />
            New Brand
          </button>
        </div>
        <SearchableSelect
          options={brandOptions}
          value={form.brand_uuid}
          onChange={v => set('brand_uuid', v)}
          placeholder="No brand selected…"
          searchPlaceholder="Search brands…"
          clearable
        />
        {quickCreate === 'brand' && (
          <QuickCreateBrand
            onCreated={uuid => { set('brand_uuid', uuid); }}
            onClose={() => setQuickCreate(null)}
          />
        )}
      </div>

      {/* ── Description ── */}
      <div className="space-y-1.5">
        <FieldLabel>Description</FieldLabel>
        <textarea
          className={cn(inputCls, 'h-20 py-2 resize-none')}
          placeholder="Brief product description…"
          value={form.description}
          onChange={e => set('description', e.target.value)}
          maxLength={1000}
        />
      </div>

      {/* ── Inventory Settings ── */}
      <SectionHeading icon={Boxes} label="Inventory Settings" />

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <FieldLabel>Low Stock Alert Level</FieldLabel>
          <input
            className={inputCls}
            type="number"
            min={0}
            value={form.low_stock_threshold}
            onChange={e => set('low_stock_threshold', Math.max(0, parseInt(e.target.value) || 0))}
          />
        </div>
        <div className="space-y-1.5">
          <FieldLabel>Expiry Alert (days before)</FieldLabel>
          <input
            className={inputCls}
            type="number"
            min={0}
            value={form.expiry_alert_days}
            disabled={!form.is_expiry_enabled}
            onChange={e => set('expiry_alert_days', Math.max(0, parseInt(e.target.value) || 0))}
          />
        </div>
        <div className="col-span-2 space-y-3">
          <Toggle
            checked={form.is_expiry_enabled}
            onChange={v => set('is_expiry_enabled', v)}
            label="Track Expiry Dates"
          />
          <Toggle
            checked={form.is_warranty_enabled}
            onChange={v => set('is_warranty_enabled', v)}
            label="Track Warranty"
          />
          <Toggle
            checked={form.is_installment_enabled}
            onChange={v => set('is_installment_enabled', v)}
            label="Allow Hire Purchase / Installment"
          />
        </div>
      </div>

      {/* ── Actions ── */}
      <div className="flex justify-end gap-3 pt-3 border-t border-border">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-muted transition-all"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={isLoading}
          className="inline-flex items-center gap-2 px-5 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 transition-all disabled:opacity-50 shadow-lg shadow-primary/20"
        >
          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          {initialData ? 'Update Product' : 'Create Product'}
        </button>
      </div>
    </form>
  );
}
