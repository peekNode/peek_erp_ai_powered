'use client';

import { LucideIcon } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '@/utils/cn';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

export interface StatItem {
  label: string;
  value: string | number;
  icon?: LucideIcon;
  iconColor?: string;
  change?: number;       // percentage change, positive = up, negative = down
  prefix?: string;
  suffix?: string;
  loading?: boolean;
}

interface StatsRowProps {
  stats: StatItem[];
  className?: string;
}

/**
 * Horizontal strip of 4 inline KPI chips.
 * Used on module header sections — Customers, Suppliers, Inventory, etc.
 */
export function StatsRow({ stats, className }: StatsRowProps) {
  return (
    <div className={cn('module-stats-strip', className)}>
      {stats.map((stat, i) => (
        <motion.div
          key={stat.label}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.06, duration: 0.25 }}
          className="stat-chip"
        >
          {stat.icon && (
            <div className={cn(
              'flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-muted/60',
              stat.iconColor,
            )}>
              <stat.icon className="w-4 h-4" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground/70 truncate">
              {stat.label}
            </p>
            {stat.loading ? (
              <div className="h-6 w-16 mt-1 rounded bg-muted animate-pulse" />
            ) : (
              <p className="text-[18px] font-bold tracking-tight text-foreground leading-tight">
                {stat.prefix}{typeof stat.value === 'number' ? stat.value.toLocaleString() : stat.value}{stat.suffix}
              </p>
            )}
          </div>

          {stat.change !== undefined && (
            <div className={cn(
              'flex flex-shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold',
              stat.change > 0 ? 'bg-emerald-500/10 text-emerald-500' :
              stat.change < 0 ? 'bg-rose-500/10 text-rose-500' :
                               'bg-muted text-muted-foreground',
            )}>
              {stat.change > 0 ? (
                <TrendingUp className="w-2.5 h-2.5" />
              ) : stat.change < 0 ? (
                <TrendingDown className="w-2.5 h-2.5" />
              ) : (
                <Minus className="w-2.5 h-2.5" />
              )}
              {Math.abs(stat.change)}%
            </div>
          )}
        </motion.div>
      ))}
    </div>
  );
}
