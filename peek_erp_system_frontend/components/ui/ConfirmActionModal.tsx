'use client';

import { AlertTriangle, CheckCircle2, Loader2, RotateCcw, Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/utils/cn';

type ConfirmActionModalProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  pending?: boolean;
  variant?: 'destructive' | 'reactivate';
};

export function ConfirmActionModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  pending = false,
  variant = 'destructive',
}: ConfirmActionModalProps) {
  const isDestructive = variant === 'destructive';

  return (
    <Modal open={open} onClose={onClose} size="sm" hideHeader>
      <div className="flex flex-col items-center text-center gap-5 pt-2 pb-1">

        {/* ── Icon ── */}
        <div className="relative">
          {/* outer soft glow ring */}
          <div
            className={cn(
              'absolute inset-0 rounded-full blur-xl opacity-30',
              isDestructive ? 'bg-destructive' : 'bg-emerald-500',
            )}
          />
          {/* icon container */}
          <div
            className={cn(
              'relative flex h-16 w-16 items-center justify-center rounded-full ring-4',
              isDestructive
                ? 'bg-destructive/10 ring-destructive/20 text-destructive'
                : 'bg-emerald-500/10 ring-emerald-500/20 text-emerald-500',
            )}
          >
            {isDestructive ? (
              <AlertTriangle className="h-7 w-7" strokeWidth={1.75} />
            ) : (
              <RotateCcw className="h-7 w-7" strokeWidth={1.75} />
            )}
          </div>
        </div>

        {/* ── Text ── */}
        <div className="space-y-2 px-2">
          <h3 className="text-lg font-bold tracking-tight">{title}</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
        </div>

        {/* ── Actions ── */}
        <div className="flex w-full flex-col gap-2.5 pt-1">
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className={cn(
              'inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold text-white transition-all duration-150',
              'shadow-lg active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none',
              isDestructive
                ? 'bg-destructive hover:bg-destructive/90 shadow-destructive/25'
                : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25',
            )}
          >
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isDestructive ? (
              <Trash2 className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {pending ? 'Processing…' : confirmLabel}
          </button>

          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className={cn(
              'inline-flex h-10 w-full items-center justify-center rounded-xl border border-border/60 text-sm font-semibold transition-all duration-150',
              'hover:bg-muted/70 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none',
            )}
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
