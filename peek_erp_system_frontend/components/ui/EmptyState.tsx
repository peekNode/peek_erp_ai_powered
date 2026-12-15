'use client';

import { LucideIcon } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '@/utils/cn';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
}

/**
 * Reusable empty state component — replaces the generic 📭 emoji pattern.
 * Used across all module pages when data arrays are empty.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={cn(
        'empty-state',
        compact && 'py-8',
        className,
      )}
    >
      {Icon && (
        <div className="relative">
          {/* Glow ring */}
          <div className="absolute inset-0 rounded-full bg-primary/10 blur-xl scale-150 opacity-50" />
          <div className="relative w-16 h-16 rounded-2xl bg-muted/60 border border-border/50 flex items-center justify-center backdrop-blur-sm">
            <Icon className="w-7 h-7 text-muted-foreground/50" />
          </div>
        </div>
      )}

      <div className="space-y-1.5 max-w-xs">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {description && (
          <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
        )}
      </div>

      {action && <div>{action}</div>}
    </motion.div>
  );
}
