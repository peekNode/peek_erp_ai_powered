'use client';

import { useMemo } from 'react';
import {
  Landmark,
  CreditCard,
  FileCheck,
  ArrowDownLeft,
  ArrowUpRight,
  RefreshCcw,
  AlertTriangle,
  Banknote,
  ReceiptText,
  ShieldAlert,
  Clock,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageContainer } from '@/components/layout/PageContainer';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';
import { useFinanceOverview } from '@/hooks/useFinance';
import { ROUTES } from '@/constants/routes';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (n: number) =>
  new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

const fmtDate = (d: string | null | undefined) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
};

// ─── Stat Card ────────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  accent = 'primary',
  href,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ElementType;
  accent?: 'primary' | 'emerald' | 'amber' | 'rose' | 'blue';
  href?: string;
}) {
  const colours = {
    primary: 'bg-primary/10 text-primary border-primary/20',
    emerald: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
    amber:   'bg-amber-500/10 text-amber-600 border-amber-500/20',
    rose:    'bg-rose-500/10 text-rose-600 border-rose-500/20',
    blue:    'bg-blue-500/10 text-blue-600 border-blue-500/20',
  };

  const inner = (
    <div className="rounded-2xl border border-border/40 bg-card p-5 flex items-start gap-4 hover:border-primary/30 transition-colors cursor-pointer">
      <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center border flex-shrink-0', colours[accent])}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">{label}</p>
        <p className="text-xl font-black leading-tight">{value}</p>
        {sub && <p className="text-[11px] text-muted-foreground mt-0.5">{sub}</p>}
      </div>
      {href && (
        <span className="text-[10px] font-black text-primary mt-1 flex-shrink-0">View →</span>
      )}
    </div>
  );

  if (href) return <Link href={href}>{inner}</Link>;
  return inner;
}

// ─── Quick-link module cards ──────────────────────────────────────────────────

const MODULES = [
  {
    label: 'Credits',
    desc: 'Track payables & receivables, settle outstanding balances.',
    href: ROUTES.BUSINESS.FINANCE_CREDITS,
    icon: CreditCard,
    accent: 'blue' as const,
  },
  {
    label: 'Cheques',
    desc: 'Manage issued cheques and update clearing status.',
    href: ROUTES.BUSINESS.FINANCE_CHEQUES,
    icon: FileCheck,
    accent: 'amber' as const,
  },
  {
    label: 'Cash',
    desc: 'Log all cash inflows and outflows with reasons.',
    href: ROUTES.BUSINESS.FINANCE_CASH,
    icon: Banknote,
    accent: 'emerald' as const,
  },
  {
    label: 'Banks',
    desc: 'Manage bank accounts and record bank transactions.',
    href: ROUTES.BUSINESS.FINANCE_BANKS,
    icon: Landmark,
    accent: 'primary' as const,
  },
];

// ─── Main page ────────────────────────────────────────────────────────────────

export default function FinanceOverviewPage() {
  const { data: overview, isLoading, isError, refetch } = useFinanceOverview();

  const recentItems = useMemo(() => {
    if (!overview) return [];
    const cash = (overview.recent_cash ?? []).map((t) => ({
      id: t.uuid,
      date: t.created_at ?? t.createdAt ?? '',
      label: t.reason,
      type: t.transaction_type === 'in' ? 'in' : 'out',
      amount: Number(t.amount),
      tag: 'Cash',
    }));
    const bank = (overview.recent_bank ?? []).map((t) => ({
      id: t.uuid,
      date: t.created_at ?? t.createdAt ?? '',
      label: t.reason ?? t.transaction_code,
      type: t.transaction_type === 'credit' ? 'in' : 'out',
      amount: Number(t.amount),
      tag: t.bank?.bank_name ?? 'Bank',
    }));
    return [...cash, ...bank]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 10);
  }, [overview]);

  return (
    <PageContainer>
      <PageHeader
        title="Finance Overview"
        description="A consolidated view of your financial position across all modules."
        actions={
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-2">
            <RefreshCcw className="w-3.5 h-3.5" /> Refresh
          </Button>
        }
      />

      {/* Overdue credit alert */}
      {!isLoading && (overview?.overdue_credits.count ?? 0) > 0 && (
        <div className="mb-6 rounded-2xl border border-rose-500/30 bg-rose-500/5 px-5 py-3 flex items-center gap-3">
          <Clock className="w-4 h-4 text-rose-600 flex-shrink-0" />
          <p className="text-sm font-bold text-rose-700">
            {overview!.overdue_credits.count} overdue credit{overview!.overdue_credits.count > 1 ? 's' : ''} — total{' '}
            {fmt(overview!.overdue_credits.total_amount)}
          </p>
          <Link
            href={ROUTES.BUSINESS.FINANCE_CREDITS}
            className="ml-auto text-[11px] font-black text-rose-600 underline underline-offset-2 hover:text-rose-800 transition-colors"
          >
            Settle Credits →
          </Link>
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-muted/30 animate-pulse" />
          ))
        ) : isError ? (
          <div className="col-span-4 py-10 flex flex-col items-center gap-3 text-muted-foreground">
            <AlertTriangle className="w-8 h-8 text-destructive/40" />
            <p className="text-sm">Failed to load overview</p>
            <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-2">
              <RefreshCcw className="w-3.5 h-3.5" /> Retry
            </Button>
          </div>
        ) : (
          <>
            <StatCard
              label="Bank Balance"
              value={fmt(overview?.total_bank_balance ?? 0)}
              icon={Landmark}
              accent="primary"
              href={ROUTES.BUSINESS.FINANCE_BANKS}
            />
            <StatCard
              label="Cash Balance"
              value={fmt(overview?.total_cash_balance ?? 0)}
              icon={Banknote}
              accent="emerald"
              href={ROUTES.BUSINESS.FINANCE_CASH}
            />
            <StatCard
              label="Active Credits"
              value={fmt(overview?.active_credits.total_amount ?? 0)}
              sub={`${overview?.active_credits.count ?? 0} records`}
              icon={CreditCard}
              accent="blue"
              href={ROUTES.BUSINESS.FINANCE_CREDITS}
            />
            <StatCard
              label="Pending Cheques"
              value={fmt(overview?.pending_cheques.total_amount ?? 0)}
              sub={`${overview?.pending_cheques.count ?? 0} cheques`}
              icon={FileCheck}
              accent="amber"
              href={ROUTES.BUSINESS.FINANCE_CHEQUES}
            />
          </>
        )}
      </div>

      {/* Overdue + cash indicator row */}
      {!isLoading && !isError && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <div className={cn(
            'rounded-2xl border p-4 flex items-center gap-3',
            (overview?.overdue_credits.count ?? 0) > 0
              ? 'border-rose-500/30 bg-rose-500/5'
              : 'border-border/40 bg-card',
          )}>
            <ShieldAlert className={cn('w-5 h-5 flex-shrink-0', (overview?.overdue_credits.count ?? 0) > 0 ? 'text-rose-600' : 'text-muted-foreground/40')} />
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Overdue Credits</p>
              <p className={cn('text-lg font-black', (overview?.overdue_credits.count ?? 0) > 0 ? 'text-rose-600' : 'text-muted-foreground')}>
                {overview?.overdue_credits.count ?? 0} records
              </p>
            </div>
          </div>
          <div className="rounded-2xl border border-border/40 bg-card p-4 flex items-center gap-3">
            <TrendingUp className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Total Cash In</p>
              <p className="text-lg font-black text-emerald-600">
                {fmt(overview?.total_cash_in ?? 0)}
              </p>
            </div>
          </div>
          <div className="rounded-2xl border border-border/40 bg-card p-4 flex items-center gap-3">
            <TrendingDown className="w-5 h-5 text-rose-600 flex-shrink-0" />
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Total Cash Out</p>
              <p className="text-lg font-black text-rose-600">
                {fmt(overview?.total_cash_out ?? 0)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Module quick-links */}
      <h2 className="text-xs font-black uppercase tracking-widest text-muted-foreground mb-3">Finance Modules</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {MODULES.map((m) => {
          const colours = {
            primary: 'bg-primary/10 text-primary border-primary/20',
            emerald: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
            amber:   'bg-amber-500/10 text-amber-600 border-amber-500/20',
            blue:    'bg-blue-500/10 text-blue-600 border-blue-500/20',
            rose:    'bg-rose-500/10 text-rose-600 border-rose-500/20',
          };
          return (
            <Link key={m.href} href={m.href}>
              <div className="rounded-2xl border border-border/40 bg-card p-5 hover:border-primary/30 hover:bg-primary/[0.02] transition-all group h-full">
                <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center border mb-3', colours[m.accent])}>
                  <m.icon className="w-5 h-5" />
                </div>
                <p className="font-black text-sm mb-1 group-hover:text-primary transition-colors">{m.label}</p>
                <p className="text-[11px] text-muted-foreground leading-relaxed">{m.desc}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Recent activity */}
      <h2 className="text-xs font-black uppercase tracking-widest text-muted-foreground mb-3">Recent Activity</h2>
      <div className="rounded-2xl border border-border/40 bg-card overflow-hidden">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-12 rounded-xl bg-muted/30 animate-pulse" />
            ))}
          </div>
        ) : recentItems.length === 0 ? (
          <div className="py-16 flex flex-col items-center gap-3 text-muted-foreground">
            <ReceiptText className="w-10 h-10 opacity-20" />
            <p className="text-sm font-medium">No recent transactions</p>
          </div>
        ) : (
          <div className="divide-y divide-border/20">
            {recentItems.map((item) => (
              <div key={item.id} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/10 transition-colors">
                <div className={cn(
                  'w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0',
                  item.type === 'in' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600',
                )}>
                  {item.type === 'in' ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold truncate">{item.label}</p>
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                    <span>{fmtDate(item.date)}</span>
                    <span className="px-1.5 py-0.5 rounded bg-muted/50 font-bold">{item.tag}</span>
                  </div>
                </div>
                <span className={cn('text-sm font-black flex-shrink-0', item.type === 'in' ? 'text-emerald-600' : 'text-rose-600')}>
                  {item.type === 'in' ? '+' : '-'}{fmt(item.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </PageContainer>
  );
}
