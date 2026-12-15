'use client';

import * as React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Supplier } from '@/types/crm.types';
import { Button } from '@/components/ui/Button';
import { Input, Label, HelperText } from '@/components/ui/Input';
import { Loader2 } from 'lucide-react';

const supplierSchema = z.object({
  name: z.string().min(2, 'Company name is required'),
  email: z.string().email('Invalid email address').optional().or(z.literal('')),
  phone: z.string().max(20).optional().or(z.literal('')),
});

type SupplierFormValues = z.infer<typeof supplierSchema>;

interface SupplierFormProps {
  initialData?: Supplier | null;
  onSubmit: (data: SupplierFormValues) => void;
  onCancel?: () => void;
  isLoading?: boolean;
}

export function SupplierForm({ initialData, onSubmit, onCancel, isLoading }: SupplierFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SupplierFormValues>({
    resolver: zodResolver(supplierSchema),
    defaultValues: initialData
      ? {
          name: initialData.name,
          email: initialData.email ?? '',
          phone: initialData.phone ?? '',
        }
      : { name: '', email: '', phone: '' },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {/* Company name */}
      <div className="space-y-2">
        <Label htmlFor="name">Company / Business Name *</Label>
        <Input
          id="name"
          {...register('name')}
          error={!!errors.name}
          placeholder="e.g. Acme Corp Ltd."
        />
        {errors.name && <HelperText error>{errors.name.message}</HelperText>}
      </div>

      {/* Email + Phone */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="email">Work Email</Label>
          <Input
            id="email"
            type="email"
            {...register('email')}
            error={!!errors.email}
            placeholder="sales@acme.com"
          />
          {errors.email && <HelperText error>{errors.email.message}</HelperText>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Phone Number</Label>
          <Input
            id="phone"
            {...register('phone')}
            placeholder="+1 555 000 0000"
          />
        </div>
      </div>

      {!initialData && (
        <p className="text-xs text-muted-foreground bg-muted/40 border border-border/40 rounded-xl px-4 py-3">
          A unique supplier code will be auto-generated upon onboarding.
        </p>
      )}

      {/* Actions */}
      <div className="flex justify-end gap-3 pt-6 border-t border-border/40">
        {onCancel && (
          <Button variant="outline" type="button" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={isLoading} className="shadow-lg shadow-primary/20 px-8">
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : initialData ? (
            'Update Supplier'
          ) : (
            'Onboard Supplier'
          )}
        </Button>
      </div>
    </form>
  );
}
