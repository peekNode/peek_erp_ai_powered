'use client';

import * as React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Branch } from '@/types/business.types';
import { Button } from '@/components/ui/Button';
import { Input, Label, HelperText } from '@/components/ui/Input';
import { Loader2 } from 'lucide-react';

const branchFields = {
  name: z.string().min(2, 'Branch name is required'),
  code: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  address: z.string().min(5, 'Address is required'),
  city: z.string().min(2, 'City is required'),
  country: z.string().min(2, 'Country is required'),
};

const branchSchemaCreate = z
  .object(branchFields)
  .superRefine((data, ctx) => {
    if (!data.code || data.code.trim().length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Branch code is required',
        path: ['code'],
      });
    }
  });

const branchSchemaEdit = z.object(branchFields);

type BranchFormValues = z.infer<typeof branchSchemaCreate>;

export interface BranchFormSubmitCreate {
  name: string;
  branch_code: string;
  branch_type: 'sub_branch';
  is_head_office: boolean;
  phone?: string;
  email?: string;
  address_line_1: string;
  city: string;
  country: string;
  status: 'active';
}

export interface BranchFormSubmitUpdate {
  name: string;
  phone?: string;
  email?: string;
  address_line_1: string;
  city: string;
  country: string;
}

interface BranchFormProps {
  initialData?: Branch | null;
  /** When true, branch code is not collected (immutable on server). */
  isEdit?: boolean;
  onSubmit: (data: BranchFormSubmitCreate | BranchFormSubmitUpdate) => void;
  onCancel?: () => void;
  isLoading?: boolean;
}

export function BranchForm({
  initialData,
  isEdit = false,
  onSubmit,
  onCancel,
  isLoading,
}: BranchFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<BranchFormValues>({
    resolver: zodResolver(isEdit ? branchSchemaEdit : branchSchemaCreate),
    defaultValues: initialData
      ? {
          name: initialData.name,
          code: initialData.code || '',
          phone: initialData.phone || '',
          email: initialData.email || '',
          address: initialData.address || '',
          city: initialData.city || '',
          country: initialData.country || '',
        }
      : {
          name: '',
          code: '',
          phone: '',
          email: '',
          address: '',
          city: '',
          country: '',
        },
  });

  const onValid = (data: BranchFormValues) => {
    if (isEdit) {
      (onSubmit as (d: BranchFormSubmitUpdate) => void)({
        name: data.name,
        phone: data.phone?.trim() || undefined,
        email: data.email?.trim() || undefined,
        address_line_1: data.address,
        city: data.city,
        country: data.country,
      });
      return;
    }
    (onSubmit as (d: BranchFormSubmitCreate) => void)({
      name: data.name,
      branch_code: data.code!.trim(),
      branch_type: 'sub_branch',
      is_head_office: false,
      phone: data.phone?.trim() || undefined,
      email: data.email?.trim() || undefined,
      address_line_1: data.address,
      city: data.city,
      country: data.country,
      status: 'active',
    });
  };

  return (
    <form onSubmit={handleSubmit(onValid)} className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="name">Branch Name</Label>
          <Input
            id="name"
            {...register('name')}
            error={!!errors.name}
            placeholder="e.g. Lagos Mainland"
          />
          {errors.name && <HelperText error>{errors.name.message}</HelperText>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="code">Branch Code</Label>
          <Input
            id="code"
            {...register('code')}
            error={!!errors.code}
            placeholder="e.g. LGS-01"
            disabled={isEdit}
            className={isEdit ? 'opacity-70' : undefined}
          />
          {errors.code && <HelperText error>{errors.code.message}</HelperText>}
          {isEdit && (
            <p className="text-[11px] text-muted-foreground">Code cannot be changed after creation.</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="email">Public Email</Label>
          <Input
            id="email"
            {...register('email')}
            error={!!errors.email}
            placeholder="lagos@business.com"
          />
          {errors.email && <HelperText error>{errors.email.message}</HelperText>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Phone Line</Label>
          <Input id="phone" {...register('phone')} error={!!errors.phone} placeholder="+234..." />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="address">Physical Address</Label>
        <Input
          id="address"
          {...register('address')}
          error={!!errors.address}
          placeholder="Street number, building..."
        />
        {errors.address && <HelperText error>{errors.address.message}</HelperText>}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="city">City</Label>
          <Input id="city" {...register('city')} error={!!errors.city} placeholder="City name..." />
          {errors.city && <HelperText error>{errors.city.message}</HelperText>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="country">Country</Label>
          <Input
            id="country"
            {...register('country')}
            error={!!errors.country}
            placeholder="Country"
          />
          {errors.country && <HelperText error>{errors.country.message}</HelperText>}
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-6 border-t border-border/40">
        <Button variant="outline" type="button" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isLoading} className="shadow-lg shadow-primary/20 px-8">
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : isEdit ? (
            'Update Branch'
          ) : (
            'Create Branch'
          )}
        </Button>
      </div>
    </form>
  );
}
