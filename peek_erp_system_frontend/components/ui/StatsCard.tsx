import { ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react';
import { cn } from '@/utils/cn';

interface StatsCardProps {
  title: string;
  value: string | number;
  change?: number;
  changeLabel?: string;
  icon: React.ElementType;
  iconColor?: string;
  prefix?: string;
  suffix?: string;
  loading?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export function StatsCard({
  title,
  value,
  change,
  changeLabel = 'vs previous period',
  icon: Icon,
  iconColor = 'text-primary',
  prefix = '',
  suffix = '',
  loading = false,
  className,
  style,
}: StatsCardProps) {
  const isPositive = change !== undefined && change > 0;
  const isNegative = change !== undefined && change < 0;
  const isNeutral = change === undefined || change === 0;

  if (loading) {
    return (
      <div className={cn('glass-card p-6 rounded-3xl animate-pulse', className)} style={style}>
        <div className="space-y-3">
          <div className="h-2.5 w-20 bg-muted rounded-full" />
          <div className="h-8 w-32 bg-muted rounded-xl" />
          <div className="h-4 w-24 bg-muted rounded-lg" />
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'glass-card p-6 rounded-[2rem] relative overflow-hidden group card-hover',
        className
      )}
      style={style}
    >
      <div className="relative z-10 flex flex-col h-full justify-between">
        <div className="mb-3">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em] pt-1">{title}</p>
            <div className={cn(
              'p-2.5 rounded-2xl bg-card border border-border/50 shadow-sm transition-all duration-300 shrink-0 group-hover:scale-110 group-hover:bg-primary/5 group-hover:border-primary/20',
              iconColor
            )}>
              <Icon className="w-5 h-5" />
            </div>
          </div>
          <h3 className="text-2xl xl:text-3xl font-bold tracking-tight whitespace-nowrap mt-1">
            {prefix && <span className="text-muted-foreground/50 text-base mr-1 font-medium">{prefix}</span>}
            {typeof value === 'number' ? value.toLocaleString(undefined, { maximumFractionDigits: 0 }) : value}
            {suffix && <span className="text-muted-foreground/50 text-base ml-1 font-medium">{suffix}</span>}
          </h3>
        </div>

        {change !== undefined && (
          <div className="flex items-center gap-2.5 mt-2">
            <div
              className={cn(
                'flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full border',
                isPositive && 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
                isNegative && 'bg-rose-500/10 text-rose-500 border-rose-500/20',
                isNeutral && 'bg-slate-500/10 text-slate-400 border-slate-500/20'
              )}
            >
              {isPositive ? <ArrowUpRight className="w-3 h-3" /> : isNegative ? <ArrowDownRight className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
              {Math.abs(change).toFixed(1)}%
            </div>
            <span className="text-[10px] font-semibold text-muted-foreground/70 uppercase tracking-widest">{changeLabel}</span>
          </div>
        )}
      </div>

      {/* Decorative background elements */}
      <div className="absolute top-0 right-0 -mr-4 -mt-4 w-24 h-24 bg-primary/5 rounded-full blur-3xl transition-all group-hover:bg-primary/10 pointer-events-none" />
      <div className="absolute -bottom-8 -left-8 w-32 h-32 bg-secondary/5 rounded-full blur-3xl transition-all group-hover:bg-secondary/10 pointer-events-none" />
      
      {/* Subtle bottom accent line */}
      <div className={cn(
        "absolute bottom-0 left-6 right-6 h-0.5 rounded-t-full transition-all duration-500 scale-x-0 group-hover:scale-x-100 opacity-50",
        isPositive ? "bg-emerald-500" : isNegative ? "bg-rose-500" : "bg-primary"
      )} />
    </div>
  );
}
