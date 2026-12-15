'use client';

import React, { useState } from 'react';
import {
  useCategories, useCreateCategory, useUpdateCategory, useDeleteCategory,
  useBrands, useCreateBrand, useUpdateBrand, useDeleteBrand,
  useSubcategories, useCreateSubcategory, useUpdateSubcategory, useDeleteSubcategory,
} from '@/hooks/useProducts';
import { DataTable } from '@/components/common/DataTable';
import { ColumnDef } from '@tanstack/react-table';
import { Category, Brand, Subcategory } from '@/types/inventory.types';
import { Edit3, Trash2, Plus, Layers, Tag, Boxes, Loader2, Save, Check } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/utils/cn';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';

// ─── Shared input styles ──────────────────────────────────────────────────────
const inputCls =
  'w-full h-9 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all placeholder:text-muted-foreground/50';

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
  return <p className="text-xs text-destructive mt-0.5">{msg}</p>;
}

/** Read-only badge showing the system-generated code on edit forms */
function AutoCodeBadge({ code }: { code: string }) {
  return (
    <div className="space-y-1.5">
      <FieldLabel>Code (auto-generated)</FieldLabel>
      <div className="flex items-center h-9 px-3 rounded-lg border border-border/50 bg-muted/40">
        <span className="text-sm font-mono text-muted-foreground">{code}</span>
      </div>
    </div>
  );
}

function FormActions({ onCancel, isPending, isEdit }: { onCancel: () => void; isPending: boolean; isEdit: boolean }) {
  return (
    <div className="flex justify-end gap-3 pt-3 border-t border-border">
      <button type="button" onClick={onCancel} className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-muted transition-all">Cancel</button>
      <button
        type="submit"
        disabled={isPending}
        className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 transition-all"
      >
        {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : isEdit ? <Save className="w-4 h-4" /> : <Check className="w-4 h-4" />}
        {isEdit ? 'Save Changes' : 'Create'}
      </button>
    </div>
  );
}

// ─── Category List ────────────────────────────────────────────────────────────
export function CategoryList() {
  const { data: categories = [], isLoading } = useCategories();
  const createMutation = useCreateCategory();
  const updateMutation = useUpdateCategory();
  const deleteMutation = useDeleteCategory();

  const [isOpen, setIsOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Category | null>(null);
  const [deleteItem, setDeleteItem] = useState<Category | null>(null);
  const [form, setForm] = useState({ name: '', description: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const openCreate = () => {
    setEditingItem(null);
    setForm({ name: '', description: '' });
    setErrors({});
    setIsOpen(true);
  };

  const openEdit = (item: Category) => {
    setEditingItem(item);
    setForm({ name: item.name, description: item.description || '' });
    setErrors({});
    setIsOpen(true);
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = 'Name is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    const data = { name: form.name.trim(), description: form.description.trim() || undefined };
    if (editingItem) {
      updateMutation.mutate({ uuid: editingItem.uuid, data }, { onSuccess: () => setIsOpen(false) });
    } else {
      createMutation.mutate(data, { onSuccess: () => setIsOpen(false) });
    }
  };

  const columns: ColumnDef<Category>[] = [
    {
      accessorKey: 'name',
      header: 'Category',
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
            <Layers className="w-4 h-4 text-primary" />
          </div>
          <div>
            <p className="font-bold text-sm">{row.original.name}</p>
            <p className="text-[10px] font-mono text-muted-foreground">{row.original.categoryCode}</p>
          </div>
        </div>
      ),
    },
    {
      accessorKey: 'description',
      header: 'Description',
      cell: ({ row }) => <span className="text-sm text-muted-foreground">{row.original.description || '—'}</span>,
    },
    {
      id: 'actions',
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => (
        <div className="flex gap-2 justify-end">
          <button onClick={() => openEdit(row.original)} className="p-2 rounded-xl bg-muted/40 hover:bg-muted transition-all border border-border/50 text-muted-foreground hover:text-primary">
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => setDeleteItem(row.original)} className="p-2 rounded-xl bg-muted/40 hover:bg-muted transition-all border border-border/50 text-muted-foreground hover:text-destructive">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold">Category Hierarchy</h3>
        <button onClick={openCreate} className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary text-primary-foreground rounded-xl text-xs font-bold hover:bg-primary/90 transition-all">
          <Plus className="w-3.5 h-3.5" /> Add Category
        </button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
      ) : (
        <DataTable columns={columns} data={categories} searchKey="name" />
      )}

      <Modal open={isOpen} onClose={() => setIsOpen(false)} title={editingItem ? 'Edit Category' : 'New Category'} icon={<Layers className="w-4 h-4" />} size="sm">
        <form onSubmit={onSubmit} className="space-y-4">
          {editingItem && <AutoCodeBadge code={editingItem.categoryCode} />}
          <div className="space-y-1.5">
            <FieldLabel required>Name</FieldLabel>
            <input className={inputCls} placeholder="e.g. Electronics" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} maxLength={150} />
            <FieldError msg={errors.name} />
          </div>
          <div className="space-y-1.5">
            <FieldLabel>Description</FieldLabel>
            <textarea className={cn(inputCls, 'h-16 py-2 resize-none')} placeholder="Optional description…" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} maxLength={255} />
          </div>
          <FormActions onCancel={() => setIsOpen(false)} isPending={createMutation.isPending || updateMutation.isPending} isEdit={!!editingItem} />
        </form>
      </Modal>

      <ConfirmActionModal
        open={!!deleteItem}
        onClose={() => setDeleteItem(null)}
        onConfirm={() => deleteMutation.mutate(deleteItem!.uuid, { onSuccess: () => setDeleteItem(null) })}
        title="Delete Category"
        description={`Delete "${deleteItem?.name}"? Products in this category may be affected.`}
        confirmLabel="Delete"
        pending={deleteMutation.isPending}
      />
    </div>
  );
}

// ─── Brand List ───────────────────────────────────────────────────────────────
export function BrandList() {
  const { data: brands = [], isLoading } = useBrands();
  const createMutation = useCreateBrand();
  const updateMutation = useUpdateBrand();
  const deleteMutation = useDeleteBrand();

  const [isOpen, setIsOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Brand | null>(null);
  const [deleteItem, setDeleteItem] = useState<Brand | null>(null);
  const [form, setForm] = useState({ name: '', description: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const openCreate = () => {
    setEditingItem(null);
    setForm({ name: '', description: '' });
    setErrors({});
    setIsOpen(true);
  };

  const openEdit = (item: Brand) => {
    setEditingItem(item);
    setForm({ name: item.name, description: item.description || '' });
    setErrors({});
    setIsOpen(true);
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = 'Name is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    const data = { name: form.name.trim(), description: form.description.trim() || undefined };
    if (editingItem) {
      updateMutation.mutate({ uuid: editingItem.uuid, data }, { onSuccess: () => setIsOpen(false) });
    } else {
      createMutation.mutate(data, { onSuccess: () => setIsOpen(false) });
    }
  };

  const columns: ColumnDef<Brand>[] = [
    {
      accessorKey: 'name',
      header: 'Brand',
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center">
            <Tag className="w-4 h-4 text-amber-500" />
          </div>
          <div>
            <p className="font-bold text-sm">{row.original.name}</p>
            <p className="text-[10px] font-mono text-muted-foreground">{row.original.brandCode}</p>
          </div>
        </div>
      ),
    },
    {
      accessorKey: 'description',
      header: 'Description',
      cell: ({ row }) => <span className="text-sm text-muted-foreground">{row.original.description || '—'}</span>,
    },
    {
      id: 'actions',
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => (
        <div className="flex gap-2 justify-end">
          <button onClick={() => openEdit(row.original)} className="p-2 rounded-xl bg-muted/40 hover:bg-muted transition-all border border-border/50 text-muted-foreground hover:text-primary">
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => setDeleteItem(row.original)} className="p-2 rounded-xl bg-muted/40 hover:bg-muted transition-all border border-border/50 text-muted-foreground hover:text-destructive">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold">Global Brands</h3>
        <button onClick={openCreate} className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary text-primary-foreground rounded-xl text-xs font-bold hover:bg-primary/90 transition-all">
          <Plus className="w-3.5 h-3.5" /> Add Brand
        </button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
      ) : (
        <DataTable columns={columns} data={brands} searchKey="name" />
      )}

      <Modal open={isOpen} onClose={() => setIsOpen(false)} title={editingItem ? 'Edit Brand' : 'New Brand'} icon={<Tag className="w-4 h-4" />} size="sm">
        <form onSubmit={onSubmit} className="space-y-4">
          {editingItem && <AutoCodeBadge code={editingItem.brandCode} />}
          <div className="space-y-1.5">
            <FieldLabel required>Name</FieldLabel>
            <input className={inputCls} placeholder="e.g. Apple Inc." value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} maxLength={150} />
            <FieldError msg={errors.name} />
          </div>
          <div className="space-y-1.5">
            <FieldLabel>Description</FieldLabel>
            <textarea className={cn(inputCls, 'h-16 py-2 resize-none')} placeholder="Optional description…" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} maxLength={255} />
          </div>
          <FormActions onCancel={() => setIsOpen(false)} isPending={createMutation.isPending || updateMutation.isPending} isEdit={!!editingItem} />
        </form>
      </Modal>

      <ConfirmActionModal
        open={!!deleteItem}
        onClose={() => setDeleteItem(null)}
        onConfirm={() => deleteMutation.mutate(deleteItem!.uuid, { onSuccess: () => setDeleteItem(null) })}
        title="Delete Brand"
        description={`Delete brand "${deleteItem?.name}"?`}
        confirmLabel="Delete"
        pending={deleteMutation.isPending}
      />
    </div>
  );
}

// ─── Subcategory List ─────────────────────────────────────────────────────────
export function SubcategoryList() {
  const { data: subcategories = [], isLoading } = useSubcategories();
  const { data: categories = [] } = useCategories();
  const createMutation = useCreateSubcategory();
  const updateMutation = useUpdateSubcategory();
  const deleteMutation = useDeleteSubcategory();

  const [isOpen, setIsOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Subcategory | null>(null);
  const [deleteItem, setDeleteItem] = useState<Subcategory | null>(null);
  const [form, setForm] = useState({ category_uuid: '', name: '', description: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const openCreate = () => {
    setEditingItem(null);
    setForm({ category_uuid: '', name: '', description: '' });
    setErrors({});
    setIsOpen(true);
  };

  const openEdit = (item: Subcategory) => {
    setEditingItem(item);
    setForm({ category_uuid: item.categoryUuid, name: item.name, description: item.description || '' });
    setErrors({});
    setIsOpen(true);
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = 'Name is required';
    if (!form.category_uuid) e.category_uuid = 'Parent category is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    const data = {
      category_uuid: form.category_uuid,
      name: form.name.trim(),
      description: form.description.trim() || undefined,
    };
    if (editingItem) {
      updateMutation.mutate({ uuid: editingItem.uuid, data }, { onSuccess: () => setIsOpen(false) });
    } else {
      createMutation.mutate(data, { onSuccess: () => setIsOpen(false) });
    }
  };

  const columns: ColumnDef<Subcategory>[] = [
    {
      accessorKey: 'name',
      header: 'Sub-category',
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center">
            <Boxes className="w-4 h-4 text-emerald-500" />
          </div>
          <div>
            <p className="font-bold text-sm">{row.original.name}</p>
            <p className="text-[10px] font-mono text-muted-foreground">{row.original.subCategoryCode}</p>
          </div>
        </div>
      ),
    },
    {
      accessorKey: 'categoryUuid',
      header: 'Parent Category',
      cell: ({ row }) => {
        const cat = categories.find(c => c.uuid === row.original.categoryUuid);
        return <span className="text-sm text-muted-foreground">{cat?.name || row.original.categoryUuid}</span>;
      },
    },
    {
      accessorKey: 'description',
      header: 'Description',
      cell: ({ row }) => <span className="text-sm text-muted-foreground">{row.original.description || '—'}</span>,
    },
    {
      id: 'actions',
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => (
        <div className="flex gap-2 justify-end">
          <button onClick={() => openEdit(row.original)} className="p-2 rounded-xl bg-muted/40 hover:bg-muted transition-all border border-border/50 text-muted-foreground hover:text-primary">
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => setDeleteItem(row.original)} className="p-2 rounded-xl bg-muted/40 hover:bg-muted transition-all border border-border/50 text-muted-foreground hover:text-destructive">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold">Sub-categories</h3>
        <button onClick={openCreate} className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary text-primary-foreground rounded-xl text-xs font-bold hover:bg-primary/90 transition-all">
          <Plus className="w-3.5 h-3.5" /> Add Sub-category
        </button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
      ) : (
        <DataTable columns={columns} data={subcategories} searchKey="name" />
      )}

      <Modal open={isOpen} onClose={() => setIsOpen(false)} title={editingItem ? 'Edit Sub-category' : 'New Sub-category'} icon={<Boxes className="w-4 h-4" />} size="sm">
        <form onSubmit={onSubmit} className="space-y-4">
          {editingItem && <AutoCodeBadge code={editingItem.subCategoryCode} />}
          <div className="space-y-1.5">
            <FieldLabel required>Name</FieldLabel>
            <input className={inputCls} placeholder="e.g. Smartphones" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} maxLength={150} />
            <FieldError msg={errors.name} />
          </div>
          <div className="space-y-1.5">
            <FieldLabel required>Parent Category</FieldLabel>
            <SearchableSelect
              options={categories.map(c => ({ value: c.uuid, label: c.name, meta: c.categoryCode }))}
              value={form.category_uuid}
              onChange={v => setForm(p => ({ ...p, category_uuid: v }))}
              placeholder="Select category…"
              searchPlaceholder="Search categories…"
            />
            <FieldError msg={errors.category_uuid} />
          </div>
          <div className="space-y-1.5">
            <FieldLabel>Description</FieldLabel>
            <textarea className={cn(inputCls, 'h-16 py-2 resize-none')} placeholder="Optional description…" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} maxLength={255} />
          </div>
          <FormActions onCancel={() => setIsOpen(false)} isPending={createMutation.isPending || updateMutation.isPending} isEdit={!!editingItem} />
        </form>
      </Modal>

      <ConfirmActionModal
        open={!!deleteItem}
        onClose={() => setDeleteItem(null)}
        onConfirm={() => deleteMutation.mutate(deleteItem!.uuid, { onSuccess: () => setDeleteItem(null) })}
        title="Delete Sub-category"
        description={`Delete sub-category "${deleteItem?.name}"?`}
        confirmLabel="Delete"
        pending={deleteMutation.isPending}
      />
    </div>
  );
}
