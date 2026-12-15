'use client';

import * as React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/Button';
import { Input, Label, HelperText } from '@/components/ui/Input';
import { Loader2 } from 'lucide-react';
import { authService } from '@/services/auth.service';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';

const schema = z
  .object({
    old_password: z.string().min(1, 'Current password is required'),
    new_password: z
      .string()
      .min(8, 'At least 8 characters')
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/,
        'Include upper, lower, number, and special (@$!%*?&)'
      ),
    confirm_password: z.string().min(1, 'Confirm your new password'),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  });

type FormValues = z.infer<typeof schema>;

export interface PasswordChangeFormProps {
  onSuccess?: () => void;
  /** Called when user dismisses without saving (Cancel). */
  onCancel?: () => void;
  /** Single-column layout for narrow panels (e.g. Account security card). */
  compact?: boolean;
}

export function PasswordChangeForm({ onSuccess, onCancel, compact }: PasswordChangeFormProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      old_password: '',
      new_password: '',
      confirm_password: '',
    },
  });

  const onSubmit = async (values: FormValues) => {
    try {
      await authService.changePassword(values.old_password, values.new_password);
      toast.success('Password updated successfully');
      reset();
      onSuccess?.();
    } catch (e: unknown) {
      const msg =
        e && typeof e === 'object' && 'response' in e
          ? (e as { response?: { data?: { message?: string } } }).response?.data?.message
          : undefined;
      toast.error(msg || 'Could not change password');
    }
  };

  const fieldWrap = compact ? 'space-y-3' : 'grid grid-cols-1 gap-4 md:grid-cols-3';

  return (
    <form onSubmit={handleSubmit(onSubmit)} className={cn('space-y-4', compact && 'space-y-3')}>
      <p className="text-xs text-muted-foreground leading-relaxed">
        Use a strong password you do not reuse elsewhere. Include upper and lower case letters, a number,
        and a special character.
      </p>

      <div className={fieldWrap}>
        <div className="space-y-2">
          <Label htmlFor="pwd-old">Current password</Label>
          <Input
            id="pwd-old"
            type="password"
            autoComplete="current-password"
            {...register('old_password')}
            error={!!errors.old_password}
          />
          {errors.old_password && <HelperText error>{errors.old_password.message}</HelperText>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="pwd-new">New password</Label>
          <Input
            id="pwd-new"
            type="password"
            autoComplete="new-password"
            {...register('new_password')}
            error={!!errors.new_password}
          />
          {errors.new_password && <HelperText error>{errors.new_password.message}</HelperText>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="pwd-confirm">Confirm new password</Label>
          <Input
            id="pwd-confirm"
            type="password"
            autoComplete="new-password"
            {...register('confirm_password')}
            error={!!errors.confirm_password}
          />
          {errors.confirm_password && (
            <HelperText error>{errors.confirm_password.message}</HelperText>
          )}
        </div>
      </div>

      <div className={cn('flex flex-wrap items-center gap-2 pt-1', compact && 'pt-0')}>
        <Button type="submit" disabled={isSubmitting} className="min-w-[140px]">
          {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save new password'}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" className="text-muted-foreground" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
