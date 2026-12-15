'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/utils/cn';
import { motion, AnimatePresence } from 'framer-motion';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  className?: string;
  /** Optional icon element rendered left of the title */
  icon?: React.ReactNode;
  /** Hides the default header entirely — use when you want a fully custom header inside children */
  hideHeader?: boolean;
}

const SIZE_CLASSES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  full: 'max-w-7xl',
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  size = 'md',
  className,
  icon,
  hideHeader = false,
}: ModalProps) {
  const showHeader = !hideHeader && (title || description);

  return (
    <Dialog.Root open={open} onOpenChange={o => !o && onClose()}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            {/* ── Backdrop ── */}
            <Dialog.Overlay asChild>
              <motion.div
                className="fixed inset-0 z-50"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                style={{
                  background:
                    'radial-gradient(ellipse at 50% 30%, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.72) 100%)',
                  backdropFilter: 'blur(8px)',
                  WebkitBackdropFilter: 'blur(8px)',
                }}
              />
            </Dialog.Overlay>

            {/* ── Panel ── */}
            <Dialog.Content asChild>
              <motion.div
                className={cn(
                  'fixed left-1/2 top-1/2 z-50 w-full -translate-x-1/2 -translate-y-1/2 px-4',
                  SIZE_CLASSES[size],
                )}
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 12 }}
                transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.8 }}
              >
                {/*
                 * Outer glow ring — gives the panel a floating feel
                 * Positioned behind the panel via negative z-index trick
                 */}
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 -z-10 rounded-[1.6rem] opacity-60"
                  style={{
                    boxShadow:
                      '0 0 0 1px hsl(var(--primary)/0.15), 0 32px 64px -16px hsl(var(--primary)/0.22), 0 8px 24px -8px rgba(0,0,0,0.4)',
                  }}
                />

                <div
                  className={cn(
                    'relative flex flex-col overflow-hidden rounded-[1.4rem] border border-border/50',
                    'bg-card shadow-2xl',
                    'max-h-[92vh]',
                    className,
                  )}
                  style={{
                    backgroundImage:
                      'radial-gradient(ellipse at 0% 0%, hsl(var(--primary)/0.05) 0%, transparent 55%)',
                  }}
                >
                  {/* ── Accent top line ── */}
                  <div
                    aria-hidden
                    className="absolute inset-x-0 top-0 h-[2px] rounded-t-[1.4rem]"
                    style={{
                      background:
                        'linear-gradient(90deg, hsl(var(--primary)) 0%, hsl(var(--primary)/0.5) 60%, transparent 100%)',
                    }}
                  />

                  {/* ── Header ── */}
                  {showHeader && (
                    <div className="flex items-start justify-between gap-4 border-b border-border/50 px-6 pb-4 pt-5">
                      <div className="flex items-start gap-3 min-w-0">
                        {icon && (
                          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20">
                            {icon}
                          </div>
                        )}
                        <div className="min-w-0">
                          {title && (
                            <Dialog.Title className="text-base font-bold leading-snug tracking-tight text-foreground">
                              {title}
                            </Dialog.Title>
                          )}
                          {description && (
                            <Dialog.Description className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
                              {description}
                            </Dialog.Description>
                          )}
                        </div>
                      </div>

                      {/* Close button */}
                      <Dialog.Close asChild>
                        <button
                          onClick={onClose}
                          className={cn(
                            'group relative mt-0.5 shrink-0 rounded-xl p-1.5 transition-all duration-150',
                            'text-muted-foreground hover:text-foreground',
                            'hover:bg-muted/80 active:scale-95',
                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                          )}
                          aria-label="Close"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </Dialog.Close>
                    </div>
                  )}

                  {/* ── Body ── */}
                  <div
                    className={cn(
                      'overflow-y-auto',
                      showHeader ? 'p-6' : 'p-6 pt-7',
                    )}
                    style={{ scrollbarWidth: 'thin' }}
                  >
                    {children}
                  </div>
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
