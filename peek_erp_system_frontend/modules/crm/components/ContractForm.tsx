'use client';

import * as React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/Button';
import { Input, Label, HelperText } from '@/components/ui/Input';
import { Loader2 } from 'lucide-react';

const contractSchema = z
  .object({
    start_date: z.string().min(1, 'Start date is required'),
    end_date: z.string().min(1, 'End date is required'),
  })
  .refine((d) => new Date(d.end_date) > new Date(d.start_date), {
    message: 'End date must be after start date',
    path: ['end_date'],
  });

export type ContractFormValues = z.infer<typeof contractSchema>;

interface ContractFormProps {
  mode: 'init' | 'upgrade';
  onSubmit: (data: ContractFormValues) => void;
  onCancel?: () => void;
  isLoading?: boolean;
}

export function ContractForm({ mode, onSubmit, onCancel, isLoading }: ContractFormProps) {
  const today = new Date().toISOString().split('T')[0];
  const nextYear = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ContractFormValues>({
    resolver: zodResolver(contractSchema),
    defaultValues: { start_date: today, end_date: nextYear },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="start_date">Start Date *</Label>
          <Input id="start_date" type="date" {...register('start_date')} error={!!errors.start_date} />
          {errors.start_date && <HelperText error>{errors.start_date.message}</HelperText>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="end_date">End Date *</Label>
          <Input id="end_date" type="date" {...register('end_date')} error={!!errors.end_date} />
          {errors.end_date && <HelperText error>{errors.end_date.message}</HelperText>}
        </div>
      </div>

      <p className="text-xs text-muted-foreground bg-muted/40 border border-border/40 rounded-xl px-4 py-3">
        {mode === 'init'
          ? 'A unique contract code (CTR-XXXX) will be auto-generated. This initializes Version 1 of the contract.'
          : 'The current active contract will be marked as expired and a new version will be created.'}
      </p>

      <div className="flex justify-end gap-3 pt-4 border-t border-border/40">
        {onCancel && (
          <Button variant="outline" type="button" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={isLoading} className="shadow-lg shadow-primary/20 px-8">
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : mode === 'init' ? (
            'Initialize Contract'
          ) : (
            'Upgrade Contract'
          )}
        </Button>
      </div>
    </form>
  );
}
