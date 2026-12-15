'use client';

import * as React from 'react';
import { useForm, DefaultValues, FieldValues, Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/Button';
import { Input, Label, HelperText } from '@/components/ui/Input';
import { Loader2 } from 'lucide-react';
import { cn } from '@/utils/cn';

export type FieldType = 'text' | 'number' | 'textarea' | 'select' | 'radio' | 'email' | 'password';

export interface FormField<T extends FieldValues> {
  name: keyof T;
  label: string;
  type: FieldType;
  placeholder?: string;
  options?: { label: string; value: string | number }[];
  gridSpan?: 1 | 2; // Defaults to 1 (in a 2-col grid)
  disabled?: boolean;
}

export interface GenericFormProps<T extends FieldValues> {
  schema: z.ZodType<T>;
  defaultValues: DefaultValues<T>;
  fields: FormField<T>[];
  onSubmit: (data: T) => void;
  onCancel?: () => void;
  isLoading?: boolean;
  submitText?: string;
  cancelText?: string;
}

export function GenericForm<T extends FieldValues>({
  schema,
  defaultValues,
  fields,
  onSubmit,
  onCancel,
  isLoading = false,
  submitText = 'Submit',
  cancelText = 'Cancel',
}: GenericFormProps<T>) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<T>({
    resolver: zodResolver(schema as any) as unknown as Resolver<T>,
    defaultValues,
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {fields.map((field) => {
          const colSpanClass = field.gridSpan === 2 ? 'col-span-1 md:col-span-2' : 'col-span-1';
          const errorMsg = errors[field.name]?.message as string | undefined;
          const hasError = !!errorMsg;

          return (
            <div key={String(field.name)} className={cn("space-y-2", colSpanClass)}>
              <Label htmlFor={String(field.name)}>{field.label}</Label>

              {field.type === 'textarea' ? (
                <textarea
                  id={String(field.name)}
                  disabled={field.disabled || isLoading}
                  {...register(field.name as any)}
                  className={cn(
                    "w-full min-h-[100px] p-3 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 transition-all",
                    hasError && "border-destructive focus-visible:ring-destructive",
                    (field.disabled || isLoading) && "opacity-50 cursor-not-allowed"
                  )}
                  placeholder={field.placeholder}
                />
              ) : field.type === 'select' ? (
                <select
                  id={String(field.name)}
                  disabled={field.disabled || isLoading}
                  {...register(field.name as any, {
                    setValueAs: (v) => (v === "" ? undefined : v)
                  })}
                  className={cn(
                    "w-full h-10 px-3 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 transition-all",
                    hasError && "border-destructive focus-visible:ring-destructive",
                    (field.disabled || isLoading) && "opacity-50 cursor-not-allowed"
                  )}
                >
                  <option value="">Select option</option>
                  {field.options?.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              ) : field.type === 'radio' ? (
                <div className="flex gap-4 items-center h-10">
                  {field.options?.map((opt) => (
                    <label key={opt.value} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        disabled={field.disabled || isLoading}
                        value={opt.value}
                        {...register(field.name as any)}
                        className="w-4 h-4 text-primary"
                      />
                      <span className="text-sm font-medium">{opt.label}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <Input
                  id={String(field.name)}
                  type={field.type}
                  disabled={field.disabled || isLoading}
                  {...register(field.name as any, {
                    setValueAs: (v) => field.type === "number" ? (v === "" ? undefined : Number(v)) : v
                  })}
                  error={hasError}
                  placeholder={field.placeholder}
                  step={field.type === 'number' ? 'any' : undefined}
                />
              )}

              {hasError && <HelperText error>{errorMsg}</HelperText>}
            </div>
          );
        })}
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t border-border/40">
        {onCancel && (
          <Button variant="outline" type="button" onClick={onCancel} disabled={isLoading}>
            {cancelText}
          </Button>
        )}
        <Button type="submit" disabled={isLoading} className="shadow-lg shadow-primary/20">
          {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {submitText}
        </Button>
      </div>
    </form>
  );
}
