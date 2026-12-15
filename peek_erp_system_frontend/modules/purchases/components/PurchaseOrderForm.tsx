'use client';

import * as React from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Purchase } from '@/types/purchase.types';
import { Supplier } from '@/types/crm.types';
import { Button } from '@/components/ui/Button';
import { Input, Label, HelperText } from '@/components/ui/Input';
import { Loader2, Plus, Trash2, Package, Truck, DollarSign } from 'lucide-react';
import { useSuppliers } from '@/hooks/useCRM';

const poItemSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  quantity: z.number().min(1, 'Min 1 unit'),
  unitPrice: z.number().min(0, 'Invalid price'),
});

const poSchema = z.object({
  supplierId: z.string().min(1, 'Supplier is required'),
  date: z.string().min(1, 'Date is required'),
  items: z.array(poItemSchema).min(1, 'At least one item required'),
  notes: z.string().optional(),
});

type POFormValues = z.infer<typeof poSchema>;

interface PurchaseOrderFormProps {
  initialData?: Purchase | null;
  onSubmit: (data: POFormValues) => void;
  isLoading?: boolean;
}

export function PurchaseOrderForm({ initialData, onSubmit, isLoading }: PurchaseOrderFormProps) {
  const { data: suppliers = [] } = useSuppliers();
  
  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<POFormValues>({
    resolver: zodResolver(poSchema),
    defaultValues: initialData ? {
      supplierId: initialData.supplier_uuid,
      date: new Date(initialData.purchased_at).toISOString().split('T')[0],
      items: [], // Simplified for now as Purchase types might vary
      notes: '',
    } : {
      supplierId: '',
      date: new Date().toISOString().split('T')[0],
      items: [{ productId: '', quantity: 1, unitPrice: 0 }],
      notes: '',
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'items',
  });

  const watchedItems = watch('items');
  const subtotal = watchedItems.reduce((acc, item) => acc + (item.quantity * item.unitPrice), 0);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <Label htmlFor="supplierId">Target Supplier</Label>
          <select
            id="supplierId"
            {...register('supplierId')}
            className="w-full h-10 px-3 rounded-xl border border-border/60 bg-muted/20 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="">Select a vendor...</option>
            {suppliers.map(s => (
              <option key={s.uuid} value={s.uuid}>{s.name}</option>
            ))}
          </select>
          {errors.supplierId && <HelperText error>{errors.supplierId.message}</HelperText>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="date">Order Date</Label>
          <Input id="date" type="date" {...register('date')} error={!!errors.date} />
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
           <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Order Line Items</Label>
           <Button type="button" variant="outline" size="sm" onClick={() => append({ productId: '', quantity: 1, unitPrice: 0 })} className="h-8 gap-1.5 rounded-lg border-primary/20 text-primary hover:bg-primary/5">
              <Plus className="w-3.5 h-3.5" /> Item
           </Button>
        </div>

        <div className="space-y-3">
          {fields.map((field, index) => (
            <div key={field.id} className="grid grid-cols-12 gap-3 items-end p-4 bg-muted/20 rounded-2xl border border-border/40 relative group">
              <div className="col-span-12 md:col-span-6 space-y-1.5">
                <Label className="text-[9px] font-bold opacity-60 uppercase">Product SKU / UUID</Label>
                <Input {...register(`items.${index}.productId` as const)} placeholder="SKU-XXXXXX" />
              </div>
              <div className="col-span-4 md:col-span-2 space-y-1.5">
                <Label className="text-[9px] font-bold opacity-60 uppercase">Qty</Label>
                <Input type="number" {...register(`items.${index}.quantity` as const, { valueAsNumber: true })} />
              </div>
              <div className="col-span-5 md:col-span-3 space-y-1.5">
                <Label className="text-[9px] font-bold opacity-60 uppercase">Cost / Unit</Label>
                <div className="relative">
                   <DollarSign className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                   <Input type="number" step="0.01" {...register(`items.${index}.unitPrice` as const, { valueAsNumber: true })} className="pl-8" />
                </div>
              </div>
              <div className="col-span-3 md:col-span-1 pb-1">
                <Button type="button" variant="outline" size="icon" onClick={() => remove(index)} className="h-9 w-9 rounded-xl border-rose-500/10 text-rose-500 hover:bg-rose-500/5">
                   <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">Fulfillment Notes</Label>
        <textarea
          id="notes"
          {...register('notes')}
          className="w-full min-h-[80px] p-3 rounded-xl border border-border/60 bg-muted/20 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium"
          placeholder="Special handling instructions..."
        />
      </div>

      <div className="p-6 rounded-[2rem] bg-primary/5 border border-primary/10 flex items-center justify-between">
         <div className="flex items-center gap-4 text-primary">
            <div className="p-3 bg-white rounded-2xl shadow-sm">
               <Truck className="w-6 h-6" />
            </div>
            <div>
               <p className="text-[10px] font-black uppercase tracking-widest leading-none mb-1 opacity-70">Estimated Settlement</p>
               <h4 className="text-2xl font-black tracking-tight">${subtotal.toLocaleString()}</h4>
            </div>
         </div>
         <Button type="submit" disabled={isLoading} className="shadow-lg shadow-primary/20 px-10 h-12 rounded-2xl font-black uppercase tracking-widest text-[10px]">
           {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Consolidate PO'}
         </Button>
      </div>
    </form>
  );
}
