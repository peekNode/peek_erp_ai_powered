'use client';

import * as React from 'react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { AuthUser } from '@/types/auth.types';
import { Button } from '@/components/ui/Button';
import { Input, Label, HelperText } from '@/components/ui/Input';
import { Loader2, Mail, User, ShieldCheck } from 'lucide-react';

const profileSchema = z.object({
  firstName: z.string().min(2, 'First name is required'),
  lastName: z.string().min(2, 'Last name is required'),
  email: z.string().email('Invalid email'),
  phone: z.string().optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

interface UserProfileFormProps {
  initialData?: AuthUser | null;
  onSubmit: (data: ProfileFormValues) => void;
  isLoading?: boolean;
}

export function UserProfileForm({ initialData, onSubmit, isLoading }: UserProfileFormProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: initialData
      ? {
          firstName: initialData.firstName ?? initialData.first_name ?? '',
          lastName: initialData.lastName ?? initialData.last_name ?? '',
          email: initialData.email,
          phone: initialData.phone ?? '',
        }
      : {
          firstName: '',
          lastName: '',
          email: '',
          phone: '',
        },
  });

  useEffect(() => {
    if (!initialData) return;
    reset({
      firstName: initialData.firstName ?? initialData.first_name ?? '',
      lastName: initialData.lastName ?? initialData.last_name ?? '',
      email: initialData.email,
      phone: initialData.phone ?? '',
    });
  }, [initialData, reset]);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <Label htmlFor="firstName">First Name</Label>
          <div className="relative">
            <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input id="firstName" {...register('firstName')} error={!!errors.firstName} className="pl-10" />
          </div>
          {errors.firstName && <HelperText error>{errors.firstName.message}</HelperText>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="lastName">Last Name</Label>
          <Input id="lastName" {...register('lastName')} error={!!errors.lastName} />
          {errors.lastName && <HelperText error>{errors.lastName.message}</HelperText>}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <Label htmlFor="email">Work Email</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input id="email" {...register('email')} error={!!errors.email} className="pl-10" />
          </div>
          {errors.email && <HelperText error>{errors.email.message}</HelperText>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Phone Number</Label>
          <Input id="phone" {...register('phone')} error={!!errors.phone} placeholder="+..." />
        </div>
      </div>

      <div className="pt-6 border-t border-border/40">
        <Button type="submit" disabled={isLoading} className="shadow-lg shadow-primary/20 px-8">
          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Update Core Profile'}
        </Button>
      </div>
    </form>
  );
}
