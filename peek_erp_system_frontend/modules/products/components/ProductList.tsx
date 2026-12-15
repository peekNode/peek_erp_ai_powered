'use client';

import React from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { Package, Edit3, Trash2, Hash, Tag, Layers } from 'lucide-react';
import { DataTable } from '@/components/common/DataTable';
import { Product } from '@/types/inventory.types';
import { cn } from '@/utils/cn';

interface ProductListProps {
  products: Product[];
  onEdit: (product: Product) => void;
  onDelete: (uuid: string) => void;
}

export function ProductList({ products, onEdit, onDelete }: ProductListProps) {
  const columns: ColumnDef<Product>[] = [
    {
      accessorKey: 'name',
      header: 'Product',
      cell: ({ row }) => {
        const p = row.original;
        return (
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-muted/60 flex items-center justify-center border border-border/50 shrink-0">
              <Package className="w-5 h-5 text-muted-foreground" />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-sm truncate">{p.name}</p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-muted-foreground bg-muted/50 px-1.5 py-0.5 rounded border border-border/40">
                  <Hash className="w-2.5 h-2.5" />
                  {p.productCode}
                </span>
                {p.sku && (
                  <span className="text-[10px] font-mono text-muted-foreground/70">{p.sku}</span>
                )}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: 'category',
      header: 'Category',
      cell: ({ row }) => {
        const p = row.original;
        return (
          <div className="space-y-1">
            {p.category ? (
              <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-primary/5 border border-primary/15 text-xs font-semibold text-primary">
                <Layers className="w-3 h-3" />
                {p.category.name}
              </div>
            ) : (
              <span className="text-xs text-muted-foreground/50">—</span>
            )}
            {p.subCategory && (
              <div className="text-[10px] text-muted-foreground ml-1">
                ↳ {p.subCategory.name}
              </div>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: 'brand',
      header: 'Brand',
      cell: ({ row }) => {
        const brand = row.original.brand;
        if (!brand) return <span className="text-xs text-muted-foreground/50">—</span>;
        return (
          <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-amber-500/8 border border-amber-500/15 text-xs font-semibold text-amber-600">
            <Tag className="w-3 h-3" />
            {brand.name}
          </div>
        );
      },
    },
    {
      accessorKey: 'unit',
      header: 'Unit',
      cell: ({ row }) => (
        <span className="text-xs font-mono font-bold bg-muted/60 px-2 py-1 rounded-lg border border-border/50">
          {row.original.unit}
        </span>
      ),
    },
    {
      accessorKey: 'lowStockThreshold',
      header: 'Low Stock Alert',
      cell: ({ row }) => (
        <span className="text-sm font-semibold">{row.original.lowStockThreshold}</span>
      ),
    },
    {
      id: 'flags',
      header: 'Flags',
      cell: ({ row }) => {
        const p = row.original;
        return (
          <div className="flex gap-1.5 flex-wrap">
            {p.isExpiryEnabled && (
              <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-amber-500/10 text-amber-600 border border-amber-500/20">
                Expiry
              </span>
            )}
            {p.isWarrantyEnabled && (
              <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-blue-500/10 text-blue-600 border border-blue-500/20">
                Warranty
              </span>
            )}
            {!p.isExpiryEnabled && !p.isWarrantyEnabled && (
              <span className="text-xs text-muted-foreground/40">—</span>
            )}
          </div>
        );
      },
    },
    {
      id: 'actions',
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-2">
          <button
            onClick={e => { e.stopPropagation(); onEdit(row.original); }}
            className="p-2 rounded-xl bg-muted/40 hover:bg-muted transition-all border border-border/50 text-muted-foreground hover:text-primary"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            onClick={e => { e.stopPropagation(); onDelete(row.original.uuid); }}
            className="p-2 rounded-xl bg-muted/40 hover:bg-muted transition-all border border-border/50 text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={products}
      searchKey="name"
      onRowClick={onEdit}
    />
  );
}
