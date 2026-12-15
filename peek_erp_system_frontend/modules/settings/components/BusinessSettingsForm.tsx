'use client';

import * as React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Business } from '@/types/business.types';
import { Button } from '@/components/ui/Button';
import { Input, Label, HelperText } from '@/components/ui/Input';
import { Loader2, Building2, Globe, Mail, Phone, MapPin } from 'lucide-react';
import { ISO_4217_CURRENCIES } from '@/constants/iso4217';

const businessSchema = z.object({
  name: z.string().min(2, 'Name is required'),
  legalName: z.string().min(2, 'Legal name is required'),
  registrationNumber: z.string().optional(),
  taxId: z.string().optional(),
  defaultCurrency: z.string().min(1, 'Selection is required'),
  industryType: z.string().optional(),
  website: z.string().url('Invalid URL').optional().or(z.literal('')),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  phone: z.string().optional(),
  address: z.string().optional(),
});

type BusinessFormValues = z.infer<typeof businessSchema>;

interface BusinessSettingsFormProps {
  initialData?: Business | null;
  onSubmit: (data: BusinessFormValues) => void;
  isLoading?: boolean;
}

export function BusinessSettingsForm({ initialData, onSubmit, isLoading }: BusinessSettingsFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<BusinessFormValues>({
    resolver: zodResolver(businessSchema),
    defaultValues: initialData ? {
      name: initialData.name,
      legalName: initialData.legalName || '',
      registrationNumber: initialData.registrationNumber || '',
      taxId: initialData.taxId || '',
      defaultCurrency: initialData.defaultCurrency || 'USD',
      industryType: initialData.industryType || '',
      website: initialData.website || '',
      email: initialData.email || '',
      phone: initialData.phone || '',
      address: initialData.address || '',
    } : {
      name: '',
      legalName: '',
      registrationNumber: '',
      taxId: '',
      defaultCurrency: 'USD',
      industryType: '',
      website: '',
      email: '',
      phone: '',
      address: '',
    },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <Label htmlFor="name">System Name</Label>
          <div className="relative">
            <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input id="name" {...register('name')} error={!!errors.name} className="pl-10" />
          </div>
          {errors.name && <HelperText error>{errors.name.message}</HelperText>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="legalName">Legal Business Name</Label>
          <Input id="legalName" {...register('legalName')} error={!!errors.legalName} />
          {errors.legalName && <HelperText error>{errors.legalName.message}</HelperText>}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="space-y-2">
          <Label htmlFor="registrationNumber">Reg No</Label>
          <Input id="registrationNumber" {...register('registrationNumber')} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="taxId">Tax / TIN</Label>
          <Input id="taxId" {...register('taxId')} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="defaultCurrency">Preferred Currency</Label>
          <select
            id="defaultCurrency"
            {...register('defaultCurrency')}
            className="w-full h-10 px-3 rounded-xl border border-border/60 bg-muted/20 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            {ISO_4217_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-border/40">
        <div className="space-y-2">
          <Label htmlFor="email">Admin Email</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input id="email" {...register('email')} className="pl-10" />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Phone Support</Label>
          <div className="relative">
            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input id="phone" {...register('phone')} className="pl-10" />
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="website">Official Website</Label>
        <div className="relative">
          <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input id="website" {...register('website')} className="pl-10" placeholder="https://..." />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="address">Registered HQ Address</Label>
        <div className="relative">
          <MapPin className="absolute left-3 top-[1.1rem] w-4 h-4 text-muted-foreground" />
          <textarea
            id="address"
            {...register('address')}
            className="w-full min-h-[100px] p-3 pl-10 rounded-xl border border-border/60 bg-muted/20 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium"
            placeholder="Complete street address..."
          />
        </div>
      </div>

      <div className="pt-6 border-t border-border/40">
        <Button type="submit" disabled={isLoading} className="shadow-lg shadow-primary/20 px-8">
          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Synchronize Business Policy'}
        </Button>
      </div>
    </form>
  );
}
