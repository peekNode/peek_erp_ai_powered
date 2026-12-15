'use client';

import { useState, useMemo, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { analyticsService } from '@/services/analytics.service';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatsCard } from '@/components/ui/StatsCard';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { useRealtimeDashboard } from '@/hooks/useRealtimeDashboard';
import { useBusinessStore } from '@/store/business.store';
import { ExplainHeader, ExplainProvider, ExplainScreen } from '@/components/ai/Explain';
import type { ExplainView } from '@/types/ai.types';
import { AnalyticsFilters } from '@/types/analytics.types';
import {
  TrendingUp, DollarSign, ShoppingCart, Users, Package, BarChart3,
  ShoppingBag, Clock, Truck, Tag, TrendingDown, Activity, Lightbulb,
  AlertTriangle, CheckCircle, Info, Calendar, Filter, ChevronRight,
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, PieChart, Pie, Cell, Legend, LineChart, Line,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, ComposedChart,
  ScatterChart, Scatter, ZAxis,
} from 'recharts';
import { cn } from '@/utils/cn';

// ─── Constants ────────────────────────────────────────────────────────────────

const PALETTE = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#3b82f6', '#8b5cf6', '#14b8a6', '#f97316'];

const CHART_STYLE = {
  contentStyle: {
    backgroundColor: 'hsl(222 28% 9%)',
    border: '1px solid hsl(220 22% 18%)',
    borderRadius: '10px',
    color: '#fff',
    fontSize: 12,
  },
  itemStyle: { color: '#cbd5e1' },
  labelStyle: { color: '#94a3b8' },
};

/** Percent of the price both products must leave as profit before a pack offer makes sense */
const PACK_MARGIN = 15;

// fmt is built inside the component so it can use the business currency

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// ─── Shared Components ────────────────────────────────────────────────────────

function SectionCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('glass-card rounded-3xl border-border/40 overflow-hidden', className)}>
      {children}
    </div>
  );
}

function InsightPanel({ insights, loading }: { insights: string[]; loading?: boolean }) {
  if (loading) {
    return (
      <div className="p-4 space-y-2">
        {[1, 2, 3].map(i => <div key={i} className="h-4 bg-muted/40 rounded animate-pulse" />)}
      </div>
    );
  }
  if (!insights || insights.length === 0) {
    return (
      <div className="p-4 flex items-center gap-2 text-sm text-muted-foreground">
        <Info className="w-4 h-4 shrink-0" />
        <span>No insights available for the selected period.</span>
      </div>
    );
  }
  return (
    <div className="p-4 space-y-2.5">
      {insights.map((text, i) => {
        const isAlert = text.toLowerCase().includes('alert') ||
          text.toLowerCase().includes('urgent') ||
          text.toLowerCase().includes('drop');
        const isGood = text.toLowerCase().includes('highest') ||
          text.toLowerCase().includes('top') ||
          text.toLowerCase().includes('increased by') ||
          text.toLowerCase().includes('leads');
        return (
          <div
            key={i}
            className={cn(
              'flex items-start gap-2.5 text-sm p-3 rounded-xl',
              isAlert ? 'bg-red-500/10 text-red-400' :
                isGood ? 'bg-emerald-500/10 text-emerald-400' :
                  'bg-muted/30 text-muted-foreground',
            )}
          >
            {isAlert ? (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            ) : isGood ? (
              <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{text}</span>
          </div>
        );
      })}
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="h-full min-h-[200px] flex flex-col items-center justify-center gap-2 text-muted-foreground">
      <BarChart3 className="w-8 h-8 opacity-30" />
      <p className="text-sm">{message}</p>
    </div>
  );
}

function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="p-6 space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-5 bg-muted/40 rounded animate-pulse" style={{ width: `${80 - i * 10}%` }} />
      ))}
    </div>
  );
}

function StockBadge({ status }: { status: string }) {
  const config: Record<string, { label: string; className: string }> = {
    out_of_stock: { label: 'Out of Stock', className: 'bg-red-500/20 text-red-400' },
    low_stock:    { label: 'Low Stock',    className: 'bg-amber-500/20 text-amber-400' },
    optimal:      { label: 'Optimal',      className: 'bg-emerald-500/20 text-emerald-400' },
    overstock:    { label: 'Overstock',    className: 'bg-blue-500/20 text-blue-400' },
  };
  const c = config[status] || { label: status, className: 'bg-muted/30 text-muted-foreground' };
  return <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-semibold', c.className)}>{c.label}</span>;
}

// ─── Tab configuration ────────────────────────────────────────────────────────

const TABS = [
  { id: 'overview',      label: 'Overview',       icon: TrendingUp   },
  { id: 'sales',         label: 'Sales',           icon: ShoppingCart },
  { id: 'inventory',     label: 'Inventory',       icon: Package      },
  { id: 'customers',     label: 'Customers',       icon: Users        },
  { id: 'profit',        label: 'Profit',          icon: DollarSign   },
  { id: 'suppliers',     label: 'Suppliers',       icon: Truck        },
  { id: 'basket',        label: 'Bought Together',          icon: ShoppingBag  },
  { id: 'transactions',  label: 'Bills',    icon: Activity     },
  { id: 'time',          label: 'Time',            icon: Clock        },
  { id: 'pricing',       label: 'Pricing',         icon: Tag          },
  { id: 'discounts',     label: 'Discounts',      icon: Tag          },
  { id: 'forecast',      label: 'Forecast',        icon: TrendingUp   },
] as const;

type TabId = (typeof TABS)[number]['id'];

// ─── Date Presets ─────────────────────────────────────────────────────────────

const buildDates = (period: string) => {
  const now = new Date();
  const end = now.toISOString().split('T')[0];
  const map: Record<string, number> = { week: 7, month: 30, quarter: 90, year: 365 };
  const days = map[period] ?? 30;
  const start = new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  return { startDate: start, endDate: end };
};

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function AnalyticsPage() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [period, setPeriod]       = useState<string>('month');
  const [groupBy, setGroupBy]     = useState<'day' | 'week' | 'month'>('day');

  const { activeBusiness, activeBranch } = useBusinessStore();
  useRealtimeDashboard();

  const fmt = useMemo(() => {
    const code = activeBusiness?.defaultCurrency ?? 'LKR';
    const sym = (() => {
      try {
        return (0).toLocaleString('en-US', {
          style: 'currency', currency: code,
          minimumFractionDigits: 0, maximumFractionDigits: 0,
        }).replace(/[\d.,\s]/g, '').trim() || 'Rs';
      } catch { return 'Rs'; }
    })();
    return {
      sym,
      currency: (v: number) => v >= 1_000
        ? `${sym}${(v / 1000).toFixed(1)}k`
        : `${sym}${Math.round(v)}`,
      pct: (v: number) => `${Number(v).toFixed(1)}%`,
      num: (v: number) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v)),
    };
  }, [activeBusiness?.defaultCurrency]);

  const filters = useMemo<Partial<AnalyticsFilters>>(() => ({
    ...buildDates(period),
    branchId: activeBranch?.uuid,
    groupBy,
  }), [period, activeBranch?.uuid, groupBy]);

  // Same dates and branch as the charts
  const view = useMemo<ExplainView>(() => {
    const { startDate, endDate } = buildDates(period);
    return { screen: activeTab, from: startDate, to: endDate, group_by: groupBy, branch_id: activeBranch?.uuid ?? null };
  }, [activeTab, period, groupBy, activeBranch?.uuid]);

  const qk = (key: string) => [
    'analytics', key, activeBusiness?.uuid, activeBranch?.uuid, period, groupBy,
  ];

  // ── Queries ─────────────────────────────────────────────────────────────────
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: qk('dashboard'),
    queryFn: () => analyticsService.getDashboardStats(filters),
    refetchInterval: 60_000,
    enabled: activeTab === 'overview',
  });

  const { data: revenue = [] } = useQuery({
    queryKey: qk('revenue'),
    queryFn: () => analyticsService.getRevenueTrend(filters),
    enabled: activeTab === 'overview',
  });

  const { data: branches = [] } = useQuery({
    queryKey: qk('branches'),
    queryFn: () => analyticsService.getBranchPerformance(buildDates(period)),
    enabled: activeTab === 'overview',
  });

  const { data: sales, isLoading: salesLoading } = useQuery({
    queryKey: qk('sales'),
    queryFn: () => analyticsService.getSalesAnalysis(filters),
    enabled: activeTab === 'sales',
  });

  const { data: inventory, isLoading: inventoryLoading } = useQuery({
    queryKey: ['analytics', 'inventory', activeBusiness?.uuid, activeBranch?.uuid],
    queryFn: () => analyticsService.getInventoryAnalysis(filters),
    enabled: activeTab === 'inventory',
  });

  const { data: customers, isLoading: customersLoading } = useQuery({
    queryKey: qk('customers'),
    queryFn: () => analyticsService.getCustomerAnalysis(filters),
    enabled: activeTab === 'customers',
  });

  const { data: profit, isLoading: profitLoading } = useQuery({
    queryKey: qk('profit'),
    queryFn: () => analyticsService.getProfitAnalysis(filters),
    enabled: activeTab === 'profit',
  });

  const { data: suppliers, isLoading: suppliersLoading } = useQuery({
    queryKey: qk('suppliers'),
    queryFn: () => analyticsService.getSupplierAnalysis(filters),
    enabled: activeTab === 'suppliers',
  });

  const { data: basket, isLoading: basketLoading } = useQuery({
    queryKey: qk('basket'),
    queryFn: () => analyticsService.getBasketAnalysis(filters),
    enabled: activeTab === 'basket',
  });

  const { data: transactions, isLoading: txLoading } = useQuery({
    queryKey: qk('transactions'),
    queryFn: () => analyticsService.getTransactionAnalysis(filters),
    enabled: activeTab === 'transactions',
  });

  const { data: time, isLoading: timeLoading } = useQuery({
    queryKey: qk('time'),
    queryFn: () => analyticsService.getTimeAnalysis(filters),
    enabled: activeTab === 'time',
  });

  const { data: pricing, isLoading: pricingLoading } = useQuery({
    queryKey: qk('pricing'),
    queryFn: () => analyticsService.getPricingAnalysis(filters),
    enabled: activeTab === 'pricing',
  });

  const { data: discounts, isLoading: discountsLoading } = useQuery({
    queryKey: qk('discounts'),
    queryFn: () => analyticsService.getDiscountAnalysis(filters),
    enabled: activeTab === 'discounts',
  });

  const { data: forecast, isLoading: forecastLoading } = useQuery({
    queryKey: ['analytics', 'forecast', activeBusiness?.uuid, activeBranch?.uuid],
    queryFn: () => analyticsService.getDemandForecast(activeBranch?.uuid),
    enabled: activeTab === 'forecast',
  });

  const handleTabChange = useCallback((tab: TabId) => setActiveTab(tab), []);

  // ─── Tab content renderers ───────────────────────────────────────────────────

  const renderOverview = () => (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {statsLoading ? (
          [1,2,3,4].map(i => <SkeletonCard key={i} />)
        ) : (
          <>
            <StatsCard title="Total Revenue"    value={stats?.totalRevenue ?? 0}   change={stats?.totalRevenueChange}   prefix={fmt.sym} icon={DollarSign}   iconColor="text-emerald-400" />
            <StatsCard title="Total Sales"      value={stats?.totalSales ?? 0}     change={stats?.totalSalesChange}     icon={ShoppingCart} iconColor="text-blue-400" />
            <StatsCard title="Total Customers"  value={stats?.totalCustomers ?? 0} change={stats?.totalCustomersChange} icon={Users}        iconColor="text-violet-400" />
            <StatsCard title="Average Bill" value={stats?.totalSales ? `${fmt.sym}${(stats.totalRevenue / stats.totalSales).toFixed(0)}` : `${fmt.sym}0`} icon={TrendingUp} iconColor="text-amber-400" />
          </>
        )}
      </div>

      {/* Revenue Trend */}
      <SectionCard>
        <ExplainHeader title="Sales and Profit" subtitle="Money from sales, and what is left after costs" explain="overview.trend" />
        <div className="p-6">
          <div className="h-72">
            {revenue.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenue}>
                  <defs>
                    <linearGradient id="rev-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="profit-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(220 22% 18%)" />
                  <XAxis dataKey="date" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} tickFormatter={fmt.currency} />
                  <Tooltip
                    {...CHART_STYLE}
                    formatter={(v) => [`${fmt.sym}${Number(v ?? 0).toLocaleString()}`, '']}
                  />
                  <Legend />
                  <Area type="monotone" dataKey="revenue" stroke="#6366f1" strokeWidth={2.5} fill="url(#rev-fill)"    name="Revenue" />
                  <Area type="monotone" dataKey="profit"  stroke="#10b981" strokeWidth={2}   fill="url(#profit-fill)" name="Profit"  />
                </AreaChart>
              </ResponsiveContainer>
            ) : <EmptyState message="No revenue data for this period." />}
          </div>
        </div>
      </SectionCard>

      {/* Branch Performance */}
      {branches.length > 0 && (
        <SectionCard>
          <ExplainHeader title="Sales by Branch" subtitle="How much each branch sold" explain="overview.branches" />
          <div className="p-6 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branches} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(220 22% 18%)" />
                <XAxis type="number" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} tickFormatter={fmt.currency} />
                <YAxis type="category" dataKey="branchName" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} width={90} />
                <Tooltip
                  {...CHART_STYLE}
                  formatter={(v) => [`${fmt.sym}${Number(v ?? 0).toLocaleString()}`, 'Revenue']}
                />
                <Bar dataKey="revenue" fill="#6366f1" radius={[0, 6, 6, 0]} name="Revenue" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      )}
    </div>
  );

  const renderSales = () => (
    <div className="space-y-6">
      {/* Summary KPIs */}
      {sales?.summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total Revenue',  value: `${fmt.sym}${sales.summary.total_revenue.toLocaleString()}`, color: 'text-emerald-400' },
            { label: 'Total Orders',   value: sales.summary.total_orders.toLocaleString(),              color: 'text-blue-400' },
            { label: 'Average Bill', value: `${fmt.sym}${sales.summary.avg_order_value.toFixed(0)}`, color: 'text-amber-400' },
            { label: 'Total Discounts', value: `${fmt.sym}${sales.summary.total_discounts.toLocaleString()}`, color: 'text-rose-400' },
          ].map(kpi => (
            <div key={kpi.label} className="glass-card rounded-2xl p-4 border-border/40">
              <p className="text-xs text-muted-foreground">{kpi.label}</p>
              <p className={cn('text-xl font-bold mt-1', kpi.color)}>{kpi.value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Sales Trend */}
        <SectionCard>
          <ExplainHeader title="Sales Over Time" subtitle="Money from sales and number of bills" explain="sales.trend" />
          <div className="p-6 h-64">
            {salesLoading ? <LoadingSkeleton /> : sales?.trend?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={sales.trend}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(220 22% 18%)" />
                  <XAxis dataKey="date" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="left" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} tickFormatter={fmt.currency} />
                  <YAxis yAxisId="right" orientation="right" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                  <Tooltip {...CHART_STYLE} />
                  <Legend />
                  <Area yAxisId="left" type="monotone" dataKey="revenue" stroke="#6366f1" strokeWidth={2.5} fill="#6366f122" name="Revenue" />
                  <Bar   yAxisId="right" dataKey="orders" fill="#10b981" radius={[3,3,0,0]} opacity={0.7} name="Orders" />
                </ComposedChart>
              </ResponsiveContainer>
            ) : <EmptyState message="No sales data for this period." />}
          </div>
        </SectionCard>

        {/* Category Breakdown */}
        <SectionCard>
          <ExplainHeader title="Sales by Product Group" subtitle="Which groups bring in the money" explain="sales.categories" />
          <div className="p-6">
            {salesLoading ? <LoadingSkeleton /> : sales?.categories?.length ? (
              <div className="flex items-center gap-4">
                <div className="h-52 w-52 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={sales.categories} cx="50%" cy="50%" innerRadius={52} outerRadius={76} paddingAngle={4} dataKey="revenue">
                        {sales.categories.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} stroke="none" />)}
                      </Pie>
                      <Tooltip
                        {...CHART_STYLE}
                        formatter={(v) => [`${fmt.sym}${Number(v ?? 0).toLocaleString()}`, 'Revenue']}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex-1 space-y-2">
                  {sales.categories.slice(0, 6).map((c, i) => {
                    const total = sales.categories.reduce((s, x) => s + x.revenue, 0);
                    const pct = total > 0 ? ((c.revenue / total) * 100).toFixed(1) : 0;
                    return (
                      <div key={c.category} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: PALETTE[i % PALETTE.length] }} />
                          <span className="text-xs truncate max-w-[110px]">{c.category || 'Uncategorised'}</span>
                        </div>
                        <div className="text-right">
                          <span className="text-xs font-bold">{pct}%</span>
                          <p className="text-[10px] text-muted-foreground">{fmt.currency(c.revenue)}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : <EmptyState message="No category data available." />}
          </div>
        </SectionCard>
      </div>

      {/* Top Products & Slow Movers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard>
          <ExplainHeader title="Best Sellers" subtitle="Products that bring in the most money" explain="sales.top_products" />
          {salesLoading ? <LoadingSkeleton rows={5} /> : (
            <table className="w-full text-sm">
              <thead className="bg-muted/20">
                <tr>
                  {['Product', 'Category', 'Qty', 'Revenue'].map(h => (
                    <th key={h} className="px-5 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {(sales?.top_products ?? []).slice(0, 8).map((p, i) => (
                  <tr key={p.product_id} className="hover:bg-muted/10 transition-all">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-muted-foreground w-4">{i + 1}</span>
                        <span className="font-medium text-xs">{p.name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-xs text-muted-foreground">{p.category || '—'}</td>
                    <td className="px-5 py-3 text-xs">{p.quantity_sold.toLocaleString()}</td>
                    <td className="px-5 py-3 text-xs font-bold text-primary">{fmt.sym}{p.revenue.toLocaleString()}</td>
                  </tr>
                ))}
                {!sales?.top_products?.length && (
                  <tr><td colSpan={4} className="px-5 py-8 text-center text-sm text-muted-foreground">No data available.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </SectionCard>

        <SectionCard>
          <ExplainHeader title="Hardly Selling" subtitle="Products with very few sales in the last 30 days" explain="sales.slow_movers" />
          {salesLoading ? <LoadingSkeleton rows={5} /> : (
            <table className="w-full text-sm">
              <thead className="bg-muted/20">
                <tr>
                  {['Product', 'Stock', 'Sold', 'Value'].map(h => (
                    <th key={h} className="px-5 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {(sales?.slow_movers ?? []).slice(0, 8).map((p, i) => (
                  <tr key={`${p.product_id}-${i}`} className="hover:bg-muted/10 transition-all">
                    <td className="px-5 py-3 text-xs font-medium">{p.name}</td>
                    <td className="px-5 py-3 text-xs text-amber-400">{p.stock_qty.toLocaleString()}</td>
                    <td className="px-5 py-3 text-xs">{p.qty_sold_in_period.toLocaleString()}</td>
                    <td className="px-5 py-3 text-xs">{fmt.sym}{(p.stock_qty * p.selling_price).toLocaleString()}</td>
                  </tr>
                ))}
                {!sales?.slow_movers?.length && (
                  <tr><td colSpan={4} className="px-5 py-8 text-center text-sm text-muted-foreground">No slow movers found.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </SectionCard>
      </div>

      {/* Sales Insights */}
      <SectionCard>
        <ExplainHeader title="Sales Insights" subtitle="Auto-generated actionable recommendations" />
        <InsightPanel insights={sales?.insights ?? []} loading={salesLoading} />
      </SectionCard>
    </div>
  );

  const renderInventory = () => (
    <div className="space-y-6">
      {/* Stock Summary KPIs */}
      {inventory?.summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {[
            { label: 'Total Products', value: inventory.summary.total_products, color: 'text-foreground' },
            { label: 'Out of Stock', value: inventory.summary.out_of_stock, color: 'text-red-400' },
            { label: 'Low Stock', value: inventory.summary.low_stock, color: 'text-amber-400' },
            { label: 'Optimal', value: inventory.summary.optimal, color: 'text-emerald-400' },
            { label: 'Overstock', value: inventory.summary.overstock, color: 'text-blue-400' },
          ].map(kpi => (
            <div key={kpi.label} className="glass-card rounded-2xl p-4 border-border/40 text-center">
              <p className={cn('text-2xl font-bold', kpi.color)}>{kpi.value}</p>
              <p className="text-xs text-muted-foreground mt-1">{kpi.label}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Stock Status Distribution */}
        <SectionCard>
          <ExplainHeader title="Is My Stock Enough?" subtitle="Products that are empty, low, fine or too many" explain="inventory.status" />
          <div className="p-6 h-56">
            {inventoryLoading ? <LoadingSkeleton /> : inventory?.summary ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[
                  { name: 'Out of Stock', value: inventory.summary.out_of_stock, fill: '#ef4444' },
                  { name: 'Low Stock',    value: inventory.summary.low_stock,    fill: '#f59e0b' },
                  { name: 'Optimal',      value: inventory.summary.optimal,      fill: '#10b981' },
                  { name: 'Overstock',    value: inventory.summary.overstock,    fill: '#3b82f6' },
                ]}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(220 22% 18%)" />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip {...CHART_STYLE} />
                  <Bar dataKey="value" radius={[6,6,0,0]} name="Products">
                    {[0,1,2,3].map(i => <Cell key={i} fill={['#ef4444','#f59e0b','#10b981','#3b82f6'][i]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : <EmptyState message="No inventory data." />}
          </div>
        </SectionCard>

        {/* Turnover by Category */}
        <SectionCard>
          <ExplainHeader title="How Fast Stock Sells" subtitle="Times the stock of each group was sold" explain="inventory.turnover" />
          <div className="p-6 h-56">
            {inventoryLoading ? <LoadingSkeleton /> : inventory?.turnover?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={inventory.turnover} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(220 22% 18%)" />
                  <XAxis type="number" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="category" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} width={80} />
                  <Tooltip {...CHART_STYLE} />
                  <Bar dataKey="turnover_rate" fill="#6366f1" radius={[0,6,6,0]} name="Turnover Rate" />
                </BarChart>
              </ResponsiveContainer>
            ) : <EmptyState message="No turnover data." />}
          </div>
        </SectionCard>
      </div>

      {/* Low Stock & Dead Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard>
          <ExplainHeader title="Empty or Nearly Empty" subtitle="Order these first" explain="inventory.low_stock" />
          {inventoryLoading ? <LoadingSkeleton rows={5} /> : (
            <table className="w-full text-sm">
              <thead className="bg-muted/20">
                <tr>
                  {['Product', 'Category', 'Qty', 'Status'].map(h => (
                    <th key={h} className="px-5 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {(inventory?.stock_levels ?? [])
                  .filter(s => s.stock_status === 'out_of_stock' || s.stock_status === 'low_stock')
                  .slice(0, 10)
                  .map((s, i) => (
                    <tr key={`${s.product_id}-${i}`} className="hover:bg-muted/10">
                      <td className="px-5 py-3 text-xs font-medium">{s.name}</td>
                      <td className="px-5 py-3 text-xs text-muted-foreground">{s.category || '—'}</td>
                      <td className="px-5 py-3 text-xs">{s.available_quantity}</td>
                      <td className="px-5 py-3"><StockBadge status={s.stock_status} /></td>
                    </tr>
                  ))}
                {!inventory?.stock_levels?.filter(s => ['out_of_stock','low_stock'].includes(s.stock_status)).length && (
                  <tr><td colSpan={4} className="px-5 py-8 text-center text-sm text-emerald-400">All products are well-stocked.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </SectionCard>

        <SectionCard>
          <ExplainHeader title="Not Sold for 60 Days" subtitle="Your money is tied up in these" explain="inventory.dead_stock" />
          {inventoryLoading ? <LoadingSkeleton rows={5} /> : (
            <table className="w-full text-sm">
              <thead className="bg-muted/20">
                <tr>
                  {['Product', 'Qty', 'Locked Value', 'Last Sold'].map(h => (
                    <th key={h} className="px-5 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {(inventory?.dead_stock ?? []).slice(0, 8).map((d, i) => (
                  <tr key={`${d.product_id}-${i}`} className="hover:bg-muted/10">
                    <td className="px-5 py-3 text-xs font-medium">{d.name}</td>
                    <td className="px-5 py-3 text-xs">{d.available_quantity}</td>
                    <td className="px-5 py-3 text-xs font-bold text-amber-400">{fmt.sym}{d.locked_value.toLocaleString()}</td>
                    <td className="px-5 py-3 text-xs text-muted-foreground">{d.last_sold_at ? new Date(d.last_sold_at).toLocaleDateString() : 'Never'}</td>
                  </tr>
                ))}
                {!inventory?.dead_stock?.length && (
                  <tr><td colSpan={4} className="px-5 py-8 text-center text-sm text-muted-foreground">No dead stock detected.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </SectionCard>
      </div>

      {/* Expiry Alerts */}
      {(inventory?.expiry_alerts?.length ?? 0) > 0 && (
        <SectionCard>
          <ExplainHeader title="Expiring Soon" subtitle="Products that expire within 30 days" explain="inventory.expiry_alerts" />
          <table className="w-full text-sm">
            <thead className="bg-muted/20">
              <tr>
                {['Product', 'Category', 'Qty', 'Expiry Date', 'Days Left', 'At-Risk Value'].map(h => (
                  <th key={h} className="px-5 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {inventory!.expiry_alerts.map((e, i) => (
                <tr key={`${e.product_id}-${i}`} className="hover:bg-muted/10">
                  <td className="px-5 py-3 text-xs font-medium">{e.name}</td>
                  <td className="px-5 py-3 text-xs text-muted-foreground">{e.category || '—'}</td>
                  <td className="px-5 py-3 text-xs">{e.available_quantity}</td>
                  <td className="px-5 py-3 text-xs">{e.expiry_date}</td>
                  <td className="px-5 py-3">
                    <span className={cn('text-xs font-bold', e.days_to_expiry <= 7 ? 'text-red-400' : 'text-amber-400')}>
                      {e.days_to_expiry}d
                    </span>
                  </td>
                  <td className="px-5 py-3 text-xs font-bold text-red-400">{fmt.sym}{e.at_risk_value.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </SectionCard>
      )}

      <SectionCard>
        <ExplainHeader title="Inventory Insights" />
        <InsightPanel insights={inventory?.insights ?? []} loading={inventoryLoading} />
      </SectionCard>
    </div>
  );

  const renderCustomers = () => (
    <div className="space-y-6">
      {/* Summary KPIs */}
      {customers?.summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total Customers',    value: customers.summary.total_customers.toLocaleString(),       color: 'text-violet-400' },
            { label: 'New Customers',      value: customers.summary.new_customers.toLocaleString(),         color: 'text-blue-400' },
            { label: 'Average Bill',   value: `${fmt.sym}${Number(customers.summary.avg_basket_value).toFixed(0)}`,     color: 'text-emerald-400' },
            { label: 'Revenue / Customer', value: `${fmt.sym}${Number(customers.summary.revenue_per_customer).toFixed(0)}`, color: 'text-amber-400' },
          ].map(kpi => (
            <div key={kpi.label} className="glass-card rounded-2xl p-4 border-border/40">
              <p className="text-xs text-muted-foreground">{kpi.label}</p>
              <p className={cn('text-xl font-bold mt-1', kpi.color)}>{kpi.value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* New vs Returning */}
        <SectionCard>
          <ExplainHeader title="New and Returning Customers" subtitle="Who came for the first time, and who came back" explain="customers.segmentation" />
          <div className="p-6 h-64">
            {customersLoading ? <LoadingSkeleton /> : customers?.segmentation?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={customers.segmentation}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(220 22% 18%)" />
                  <XAxis dataKey="week" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                  <Tooltip {...CHART_STYLE} />
                  <Legend />
                  <Bar dataKey="new_customers"       name="New"       fill="#6366f1" radius={[3,3,0,0]} stackId="a" />
                  <Bar dataKey="returning_customers" name="Returning" fill="#10b981" radius={[3,3,0,0]} stackId="a" />
                </BarChart>
              </ResponsiveContainer>
            ) : <EmptyState message="No customer segmentation data." />}
          </div>
        </SectionCard>

        {/* Peak Hours Heatmap */}
        <SectionCard>
          <ExplainHeader title="Busy Hours" subtitle="Number of bills in each hour" explain="customers.peak_hours" />
          <div className="p-6 h-64">
            {customersLoading ? <LoadingSkeleton /> : customers?.peak_hours?.length ? (() => {
              const byHour = Array.from({ length: 24 }, (_, h) => {
                const point = customers.peak_hours.find(p => p.hour === h);
                return { hour: `${h}:00`, count: point?.transaction_count ?? 0 };
              });
              const max = Math.max(...byHour.map(h => h.count), 1);
              return (
                <div className="h-full flex flex-col justify-between">
                  <div className="flex items-end gap-0.5 h-48">
                    {byHour.map(h => (
                      <div key={h.hour} className="flex-1 h-full flex flex-col items-center justify-end" title={`${h.hour}: ${h.count} tx`}>
                        <div
                          className="w-full rounded-t-sm transition-all"
                          style={{
                            height: `${(h.count / max) * 100}%`,
                            minHeight: h.count > 0 ? 4 : 0,
                            backgroundColor: h.count > max * 0.7 ? '#6366f1' : h.count > max * 0.4 ? '#6366f180' : '#6366f130',
                          }}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between text-[9px] text-muted-foreground mt-1">
                    <span>0:00</span><span>6:00</span><span>12:00</span><span>18:00</span><span>23:00</span>
                  </div>
                </div>
              );
            })() : <EmptyState message="No peak hour data." />}
          </div>
        </SectionCard>
      </div>

      {/* Top Customers */}
      <SectionCard>
        <ExplainHeader title="Best Customers" subtitle="Customers who spent the most" explain="customers.top_customers" />
        {customersLoading ? <LoadingSkeleton rows={5} /> : (
          <table className="w-full text-sm">
            <thead className="bg-muted/20">
              <tr>
                {['Customer', 'Phone', 'Visits', 'Total Spend', 'Avg Basket'].map(h => (
                  <th key={h} className="px-5 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {(customers?.top_customers ?? []).map((c, i) => (
                <tr key={c.customer_id} className="hover:bg-muted/10">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center text-[10px] font-bold text-primary shrink-0">
                        {i + 1}
                      </div>
                      <span className="text-xs font-medium">{c.name}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-xs text-muted-foreground">{c.phone || '—'}</td>
                  <td className="px-5 py-3 text-xs">{c.visit_count}</td>
                  <td className="px-5 py-3 text-xs font-bold text-primary">{fmt.sym}{c.total_spend.toLocaleString()}</td>
                  <td className="px-5 py-3 text-xs">{fmt.sym}{c.avg_basket.toFixed(0)}</td>
                </tr>
              ))}
              {!customers?.top_customers?.length && (
                <tr><td colSpan={5} className="px-5 py-8 text-center text-sm text-muted-foreground">No customer data.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </SectionCard>

      <SectionCard>
        <ExplainHeader title="Customer Insights" />
        <InsightPanel insights={customers?.insights ?? []} loading={customersLoading} />
      </SectionCard>
    </div>
  );

  const renderProfit = () => (
    <div className="space-y-6">
      {/* Revenue vs Profit Trend */}
      <SectionCard>
        <ExplainHeader title="Sales, Cost and Profit" subtitle="What you sold, what it cost, and what is left" explain="profit.trend" />
        <div className="p-6 h-72">
          {profitLoading ? <LoadingSkeleton /> : profit?.revenue_trend?.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={profit.revenue_trend}>
                <defs>
                  <linearGradient id="prf-rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="prf-prf" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(220 22% 18%)" />
                <XAxis dataKey="date" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} tickFormatter={fmt.currency} />
                <Tooltip {...CHART_STYLE} formatter={(v) => [`${fmt.sym}${Number(v ?? 0).toLocaleString()}`, '']} />
                <Legend />
                <Area type="monotone" dataKey="revenue"      stroke="#6366f1" strokeWidth={2.5} fill="url(#prf-rev)" name="Revenue" />
                <Area type="monotone" dataKey="gross_profit" stroke="#10b981" strokeWidth={2}   fill="url(#prf-prf)" name="Gross Profit" />
                <Area type="monotone" dataKey="cogs"         stroke="#f43f5e" strokeWidth={1.5} fill="#f43f5e18"     name="COGS" />
              </AreaChart>
            </ResponsiveContainer>
          ) : <EmptyState message="No profit trend data." />}
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Margin by Category */}
        <SectionCard>
          <ExplainHeader title="Profit by Product Group" subtitle="What is left of every 100 you sell" explain="profit.by_category" />
          <div className="p-6 h-64">
            {profitLoading ? <LoadingSkeleton /> : profit?.by_category?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={profit.by_category} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(220 22% 18%)" />
                  <XAxis type="number" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} tickFormatter={v => `${v}%`} />
                  <YAxis type="category" dataKey="category" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} width={80} />
                  <Tooltip {...CHART_STYLE} formatter={(v) => [`${Number(v ?? 0).toFixed(1)}%`, 'Margin']} />
                  <Bar dataKey="margin_pct" radius={[0,6,6,0]} name="Margin %">
                    {profit.by_category.map((c, i) => (
                      <Cell key={i} fill={c.margin_pct >= 20 ? '#10b981' : c.margin_pct >= 10 ? '#f59e0b' : '#ef4444'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : <EmptyState message="No margin data." />}
          </div>
        </SectionCard>

        {/* Profit by Product */}
        <SectionCard>
          <ExplainHeader title="Profit by Product" subtitle="Sales, cost and profit of each product" explain="profit.by_product" />
          {profitLoading ? <LoadingSkeleton rows={5} /> : (
            <table className="w-full text-sm">
              <thead className="bg-muted/20">
                <tr>
                  {['Product', 'Revenue', 'COGS', 'Profit', 'Margin'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {(profit?.by_product ?? []).slice(0, 8).map(p => (
                  <tr key={p.product_id} className="hover:bg-muted/10">
                    <td className="px-4 py-3 text-xs font-medium max-w-[120px] truncate">{p.name}</td>
                    <td className="px-4 py-3 text-xs">{fmt.sym}{p.revenue.toLocaleString()}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{fmt.sym}{p.cogs.toLocaleString()}</td>
                    <td className="px-4 py-3 text-xs font-bold text-emerald-400">{fmt.sym}{p.gross_profit.toLocaleString()}</td>
                    <td className="px-4 py-3">
                      <span className={cn('text-xs font-bold', p.margin_pct >= 20 ? 'text-emerald-400' : p.margin_pct >= 10 ? 'text-amber-400' : 'text-red-400')}>
                        {p.margin_pct.toFixed(1)}%
                      </span>
                    </td>
                  </tr>
                ))}
                {!profit?.by_product?.length && (
                  <tr><td colSpan={5} className="px-5 py-8 text-center text-sm text-muted-foreground">No product profit data.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </SectionCard>
      </div>

      <SectionCard>
        <ExplainHeader title="Profit Insights" />
        <InsightPanel insights={profit?.insights ?? []} loading={profitLoading} />
      </SectionCard>
    </div>
  );

  const renderSuppliers = () => (
    <div className="space-y-6">
      {/* Purchase Cost Trend */}
      <SectionCard>
        <ExplainHeader title="Spent on Buying Goods" subtitle="How much you bought over time" explain="suppliers.trend" />
        <div className="p-6 h-64">
          {suppliersLoading ? <LoadingSkeleton /> : suppliers?.trend?.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={suppliers.trend}>
                <defs>
                  <linearGradient id="sup-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(220 22% 18%)" />
                <XAxis dataKey="date" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} tickFormatter={fmt.currency} />
                <Tooltip {...CHART_STYLE} formatter={(v) => [`${fmt.sym}${Number(v ?? 0).toLocaleString()}`, '']} />
                <Legend />
                <Area type="monotone" dataKey="total_cost"     stroke="#f59e0b" strokeWidth={2.5} fill="url(#sup-fill)" name="Purchase Cost" />
                <Area type="monotone" dataKey="total_discount" stroke="#10b981" strokeWidth={1.5} fill="#10b98122"      name="Discounts Received" />
              </AreaChart>
            </ResponsiveContainer>
          ) : <EmptyState message="No purchase trend data." />}
        </div>
      </SectionCard>

      {/* Supplier Comparison */}
      <SectionCard>
        <ExplainHeader title="Biggest Suppliers" subtitle="Who you buy the most from" explain="suppliers.suppliers" />
        {suppliersLoading ? <LoadingSkeleton rows={5} /> : (
          <table className="w-full text-sm">
            <thead className="bg-muted/20">
              <tr>
                {['Supplier', 'Status', 'Orders', 'Total Purchased', 'Avg Order', 'Discounts'].map(h => (
                  <th key={h} className="px-5 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {(suppliers?.suppliers ?? []).map((s, i) => (
                <tr key={s.supplier_id} className="hover:bg-muted/10">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-muted-foreground w-4">{i+1}</span>
                      <span className="text-xs font-medium">{s.name}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <span className={cn('text-[10px] font-semibold px-2 py-0.5 rounded-full', s.status === 'active' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-muted/30 text-muted-foreground')}>
                      {s.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-xs">{s.order_count}</td>
                  <td className="px-5 py-3 text-xs font-bold">{fmt.sym}{s.total_purchased.toLocaleString()}</td>
                  <td className="px-5 py-3 text-xs">{fmt.sym}{s.avg_order_value.toFixed(0)}</td>
                  <td className="px-5 py-3 text-xs text-emerald-400">{fmt.sym}{s.total_discount.toLocaleString()}</td>
                </tr>
              ))}
              {!suppliers?.suppliers?.length && (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-sm text-muted-foreground">No supplier data.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </SectionCard>

      <SectionCard>
        <ExplainHeader title="Supplier Insights" />
        <InsightPanel insights={suppliers?.insights ?? []} loading={suppliersLoading} />
      </SectionCard>
    </div>
  );

  const renderBasket = () => (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Product Pairs Chart */}
        <SectionCard>
          <ExplainHeader title="Products Bought Together" subtitle="Of 100 customers who buy the first, how many also buy the second" explain="basket.pairs" />
          <div className="p-6 h-72">
            {basketLoading ? <LoadingSkeleton /> : basket?.product_pairs?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={basket.product_pairs.slice(0, 8).map(p => ({
                    pair: `${p.product_1} + ${p.product_2}`,
                    share: p.share_pct,
                  }))}
                  layout="vertical"
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(220 22% 18%)" />
                  <XAxis type="number" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="pair" stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} width={190} interval={0} />
                  <Tooltip {...CHART_STYLE} />
                  <Bar dataKey="share" fill="#8b5cf6" radius={[0,6,6,0]} name="Of 100 buyers" />
                </BarChart>
              </ResponsiveContainer>
            ) : <EmptyState message="Not enough data for basket analysis. More transactions are needed." />}
          </div>
        </SectionCard>

        {/* Category Pairs */}
        <SectionCard>
          <ExplainHeader title="Product Groups Bought Together" subtitle="Groups that are often on the same bill" explain="basket.categories" />
          <div className="p-6 h-72">
            {basketLoading ? <LoadingSkeleton /> : basket?.category_pairs?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={basket.category_pairs.slice(0, 8).map(c => ({
                    pair: `${c.category_1} × ${c.category_2}`,
                    frequency: c.frequency,
                  }))}
                  layout="vertical"
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(220 22% 18%)" />
                  <XAxis type="number" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="pair" stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} width={130} />
                  <Tooltip {...CHART_STYLE} />
                  <Bar dataKey="frequency" fill="#ec4899" radius={[0,6,6,0]} name="Bills with both" />
                </BarChart>
              </ResponsiveContainer>
            ) : <EmptyState message="No category pair data." />}
          </div>
        </SectionCard>
      </div>

      {/* What the suggestion box on the bill brings in */}
      <SectionCard>
        <ExplainHeader title="Suggestions at the Till" subtitle="Products cashiers added from the suggestion box on the bill" explain="basket.till" />
        <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-3">
          {[
            { label: 'Products added', value: (basket?.till_suggestions.added ?? 0).toLocaleString() },
            { label: 'Bills with an added product', value: (basket?.till_suggestions.bills ?? 0).toLocaleString() },
            { label: 'Extra sales', value: `${fmt.sym}${Math.round(basket?.till_suggestions.amount ?? 0).toLocaleString()}` },
          ].map(x => (
            <div key={x.label}>
              <p className="text-xs text-muted-foreground">{x.label}</p>
              <p className="mt-1 text-xl font-bold">{basketLoading ? '…' : x.value}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Product Pairs Table */}
      <SectionCard>
        <ExplainHeader title="What to Do with These Products" subtitle="Strongest connections first. An offer is only suggested when both products leave enough profit." />
        {basketLoading ? <LoadingSkeleton rows={5} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/20">
                <tr>
                  {['Customer buys', 'Also buys', 'How often', 'Bills with both', 'Compared with chance', 'Idea'].map(h => (
                    <th key={h} className="px-5 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {(basket?.product_pairs ?? []).slice(0, 10).map(p => (
                  <tr key={`${p.product_1_id}-${p.product_2_id}`} className="hover:bg-muted/10">
                    <td className="px-5 py-3 text-xs font-medium">{p.product_1}</td>
                    <td className="px-5 py-3 text-xs font-medium">{p.product_2}</td>
                    <td className="px-5 py-3 text-xs font-bold">{Math.round(p.share_pct)} of 100</td>
                    <td className="px-5 py-3 text-xs">{p.frequency.toLocaleString()}</td>
                    <td className="px-5 py-3 text-xs">{p.lift} times more</td>
                    <td className="px-5 py-3 text-xs text-muted-foreground">
                      {Math.min(p.margin_1_pct ?? 0, p.margin_2_pct ?? 0) >= PACK_MARGIN
                        ? 'Place side by side, or sell as a pack with a small discount'
                        : 'Place side by side. No discount: they leave little profit'}
                    </td>
                  </tr>
                ))}
                {!basket?.product_pairs?.length && (
                  <tr><td colSpan={6} className="px-5 py-8 text-center text-sm text-muted-foreground">Not enough bills yet to find products that belong together.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard>
        <ExplainHeader title="Good to Know" />
        <InsightPanel insights={basket?.insights ?? []} loading={basketLoading} />
      </SectionCard>
    </div>
  );

  const renderTransactions = () => (
    <div className="space-y-6">
      {/* Summary KPIs */}
      {transactions?.summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total Transactions',  value: transactions.summary.total_transactions.toLocaleString(),    color: 'text-blue-400' },
            { label: 'Average Bill',     value: `${fmt.sym}${Number(transactions.summary.avg_transaction_value).toFixed(0)}`, color: 'text-emerald-400' },
            { label: 'Products per Bill',      value: Number(transactions.summary.avg_items_per_tx).toFixed(1),    color: 'text-amber-400' },
            { label: 'Total Discounts',     value: `${fmt.sym}${Number(transactions.summary.total_discounts).toLocaleString()}`, color: 'text-rose-400' },
          ].map(kpi => (
            <div key={kpi.label} className="glass-card rounded-2xl p-4 border-border/40">
              <p className="text-xs text-muted-foreground">{kpi.label}</p>
              <p className={cn('text-xl font-bold mt-1', kpi.color)}>{kpi.value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Transaction Trend */}
        <SectionCard>
          <ExplainHeader title="Number of Bills" subtitle="Bills on each day" explain="transactions.trend" />
          <div className="p-6 h-64">
            {txLoading ? <LoadingSkeleton /> : transactions?.trend?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={transactions.trend}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(220 22% 18%)" />
                  <XAxis dataKey="date" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                  <Tooltip {...CHART_STYLE} />
                  <Legend />
                  <Line type="monotone" dataKey="transactions" stroke="#6366f1" strokeWidth={2.5} dot={false} name="Transactions" />
                  <Line type="monotone" dataKey="avg_items"    stroke="#10b981" strokeWidth={1.5} dot={false} name="Avg Items" />
                </LineChart>
              </ResponsiveContainer>
            ) : <EmptyState message="No transaction data." />}
          </div>
        </SectionCard>

        {/* Payment Methods */}
        <SectionCard>
          <ExplainHeader title="How Customers Pay" subtitle="Share of sales by way of paying" explain="transactions.payment_methods" />
          <div className="p-6">
            {txLoading ? <LoadingSkeleton /> : transactions?.payment_methods?.length ? (
              <div className="flex items-center gap-6">
                <div className="h-48 w-48 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={transactions.payment_methods} cx="50%" cy="50%" innerRadius={48} outerRadius={72} paddingAngle={4} dataKey="revenue">
                        {transactions.payment_methods.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} stroke="none" />)}
                      </Pie>
                      <Tooltip {...CHART_STYLE} formatter={(v) => [`${fmt.sym}${Number(v ?? 0).toLocaleString()}`, '']} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex-1 space-y-3">
                  {transactions.payment_methods.map((m, i) => (
                    <div key={m.method} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: PALETTE[i % PALETTE.length] }} />
                        <span className="text-xs capitalize">{m.method}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-bold">{m.pct.toFixed(1)}%</span>
                        <p className="text-[10px] text-muted-foreground">{m.count} tx</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : <EmptyState message="No payment method data." />}
          </div>
        </SectionCard>
      </div>

      <SectionCard>
        <ExplainHeader title="Transaction Insights" />
        <InsightPanel insights={transactions?.insights ?? []} loading={txLoading} />
      </SectionCard>
    </div>
  );

  const renderTime = () => (
    <div className="space-y-6">
      {/* Hourly Distribution */}
      <SectionCard>
        <ExplainHeader title="Sales in Each Hour" subtitle="Bills and money for each hour of the day" explain="time.by_hour" />
        <div className="p-6 h-64">
          {timeLoading ? <LoadingSkeleton /> : time?.by_hour?.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={Array.from({ length: 24 }, (_, h) => {
                const p = time.by_hour.find(x => x.hour === h);
                return { hour: `${h}h`, transactions: p?.transactions ?? 0, revenue: p?.revenue ?? 0 };
              })}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(220 22% 18%)" />
                <XAxis dataKey="hour" stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} />
                <YAxis yAxisId="left" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis yAxisId="right" orientation="right" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} tickFormatter={fmt.currency} />
                <Tooltip {...CHART_STYLE} />
                <Legend />
                <Bar yAxisId="left" dataKey="transactions" fill="#6366f144" radius={[3,3,0,0]} name="Transactions">
                  {Array.from({ length: 24 }, (_, h) => {
                    const p = time.by_hour.find(x => x.hour === h);
                    const max = Math.max(...time.by_hour.map(x => x.transactions), 1);
                    const intensity = ((p?.transactions ?? 0) / max);
                    const r = Math.round(99 + intensity * 156);
                    const g = Math.round(102 - intensity * 60);
                    const b = Math.round(241 - intensity * 50);
                    return <Cell key={h} fill={`rgb(${r},${g},${b})`} />;
                  })}
                </Bar>
                <Line yAxisId="right" type="monotone" dataKey="revenue" stroke="#10b981" strokeWidth={2} dot={false} name="Revenue" />
              </ComposedChart>
            </ResponsiveContainer>
          ) : <EmptyState message="No hourly data." />}
        </div>
      </SectionCard>

      {/* Seasonal Trends */}
      <SectionCard>
        <ExplainHeader title="Sales by Month" subtitle="The past 12 months" explain="time.seasonal" />
        <div className="p-6 h-64">
          {timeLoading ? <LoadingSkeleton /> : time?.seasonal?.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={time.seasonal}>
                <defs>
                  <linearGradient id="seasonal-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(220 22% 18%)" />
                <XAxis dataKey="month_label" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} tickFormatter={fmt.currency} />
                <Tooltip {...CHART_STYLE} formatter={(v) => [`${fmt.sym}${Number(v ?? 0).toLocaleString()}`, '']} />
                <Legend />
                <Area type="monotone" dataKey="revenue"      stroke="#6366f1" strokeWidth={2.5} fill="url(#seasonal-fill)" name="Revenue" />
                <Line type="monotone" dataKey="transactions" stroke="#f59e0b" strokeWidth={1.5} dot={false}                name="Transactions" />
              </AreaChart>
            </ResponsiveContainer>
          ) : <EmptyState message="Seasonal data requires at least 3 months of history." />}
        </div>
      </SectionCard>

      <SectionCard>
        <ExplainHeader title="Time-Based Insights" />
        <InsightPanel insights={time?.insights ?? []} loading={timeLoading} />
      </SectionCard>
    </div>
  );

  const renderPricing = () => (
    <div className="space-y-6">
      {/* Markup Scatter */}
      <SectionCard>
        <ExplainHeader title="Are My Prices Right?" subtitle="What you add to the cost, against how much it sells" explain="pricing.products" />
        <div className="p-6 h-64">
          {pricingLoading ? <LoadingSkeleton /> : pricing?.products?.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 22% 18%)" />
                <XAxis type="number" dataKey="markup_pct"     name="Markup %"  stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} unit="%" />
                <YAxis type="number" dataKey="revenue"        name="Revenue"   stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} tickFormatter={fmt.currency} />
                <ZAxis type="number" dataKey="units_sold"     range={[50, 400]} />
                <Tooltip
                  {...CHART_STYLE}
                  content={({ payload }) => {
                    if (!payload?.length) return null;
                    const d = payload[0].payload;
                    return (
                      <div style={CHART_STYLE.contentStyle}>
                        <p className="font-bold text-xs mb-1">{d.name}</p>
                        <p className="text-[11px] text-slate-400">Markup: {d.markup_pct.toFixed(1)}%</p>
                        <p className="text-[11px] text-slate-400">Revenue: ${d.revenue.toLocaleString()}</p>
                        <p className="text-[11px] text-slate-400">Units: {d.units_sold}</p>
                      </div>
                    );
                  }}
                />
                <Scatter data={pricing.products} fill="#6366f1" opacity={0.75} />
              </ScatterChart>
            </ResponsiveContainer>
          ) : <EmptyState message="No pricing data." />}
        </div>
      </SectionCard>

      {/* Pricing Table */}
      <SectionCard>
        <ExplainHeader title="Price List" subtitle="Cost, selling price and what you add, per product" />
        {pricingLoading ? <LoadingSkeleton rows={5} /> : (
          <table className="w-full text-sm">
            <thead className="bg-muted/20">
              <tr>
                {['Product', 'Category', 'Buy Price', 'Sell Price', 'Markup', 'Units Sold', 'Revenue'].map(h => (
                  <th key={h} className="px-5 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {(pricing?.products ?? []).map(p => (
                <tr key={p.product_id} className="hover:bg-muted/10">
                  <td className="px-5 py-3 text-xs font-medium">{p.name}</td>
                  <td className="px-5 py-3 text-xs text-muted-foreground">{p.category || '—'}</td>
                  <td className="px-5 py-3 text-xs">{fmt.sym}{p.avg_purchase_price.toFixed(2)}</td>
                  <td className="px-5 py-3 text-xs">{fmt.sym}{p.avg_selling_price.toFixed(2)}</td>
                  <td className="px-5 py-3">
                    <span className={cn('text-xs font-bold', p.markup_pct >= 30 ? 'text-emerald-400' : p.markup_pct >= 10 ? 'text-amber-400' : 'text-red-400')}>
                      {p.markup_pct.toFixed(1)}%
                    </span>
                  </td>
                  <td className="px-5 py-3 text-xs">{p.units_sold.toLocaleString()}</td>
                  <td className="px-5 py-3 text-xs font-bold">{fmt.sym}{p.revenue.toLocaleString()}</td>
                </tr>
              ))}
              {!pricing?.products?.length && (
                <tr><td colSpan={7} className="px-5 py-8 text-center text-sm text-muted-foreground">No pricing data.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </SectionCard>

      <SectionCard>
        <ExplainHeader title="Pricing Insights" />
        <InsightPanel insights={pricing?.insights ?? []} loading={pricingLoading} />
      </SectionCard>
    </div>
  );

  const renderDiscounts = () => (
    <div className="space-y-6">
      {/* Summary */}
      {discounts?.summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Gross Revenue',     value: `${fmt.sym}${Number(discounts.summary.gross_revenue).toLocaleString()}`,   color: 'text-foreground' },
            { label: 'Net Revenue',       value: `${fmt.sym}${Number(discounts.summary.net_revenue).toLocaleString()}`,     color: 'text-blue-400' },
            { label: 'Total Discounts',   value: `${fmt.sym}${Number(discounts.summary.total_discounts).toLocaleString()}`, color: 'text-rose-400' },
            { label: 'Discount Rate',     value: `${Number(discounts.summary.discount_rate_pct).toFixed(1)}%`,     color: Number(discounts.summary.discount_rate_pct) > 15 ? 'text-red-400' : 'text-amber-400' },
          ].map(kpi => (
            <div key={kpi.label} className="glass-card rounded-2xl p-4 border-border/40">
              <p className="text-xs text-muted-foreground">{kpi.label}</p>
              <p className={cn('text-xl font-bold mt-1', kpi.color)}>{kpi.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Discount Trend */}
      <SectionCard>
        <ExplainHeader title="Discounts Over Time" subtitle="Sales, and how much was given away" explain="discounts.trend" />
        <div className="p-6 h-64">
          {discountsLoading ? <LoadingSkeleton /> : discounts?.trend?.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={discounts.trend}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(220 22% 18%)" />
                <XAxis dataKey="date" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis yAxisId="left" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} tickFormatter={fmt.currency} />
                <YAxis yAxisId="right" orientation="right" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                <Tooltip {...CHART_STYLE} />
                <Legend />
                <Area yAxisId="left" type="monotone" dataKey="revenue"          stroke="#6366f1" strokeWidth={2} fill="#6366f122"    name="Revenue" />
                <Area yAxisId="left" type="monotone" dataKey="total_discounts"  stroke="#ec4899" strokeWidth={2} fill="#ec489922"    name="Discounts" />
                <Line yAxisId="right" type="monotone" dataKey="discounted_transactions" stroke="#f59e0b" strokeWidth={1.5} dot={false} name="Discounted Tx" />
              </ComposedChart>
            </ResponsiveContainer>
          ) : <EmptyState message="No discount trend data." />}
        </div>
      </SectionCard>

      <SectionCard>
        <ExplainHeader title="Promotion Insights" />
        <InsightPanel insights={discounts?.insights ?? []} loading={discountsLoading} />
      </SectionCard>
    </div>
  );

  const renderForecast = () => (
    <div className="space-y-6">
      {/* Top Forecast Products */}
      {(forecast?.forecast ?? []).slice(0, 3).map(p => (
        <SectionCard key={p.product_id}>
          <ExplainHeader
            title={p.product_name}
            subtitle={`${p.category} — avg ${p.avg_daily_qty.toFixed(1)} units/day · suggested stock: ${p.suggested_stock} units`}
          />
          <div className="p-6 h-52">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={p.forecast_points}>
                <defs>
                  <linearGradient id={`fc-${p.product_id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(220 22% 18%)" />
                <XAxis dataKey="date" stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                <Tooltip {...CHART_STYLE} />
                <Legend />
                <Area type="monotone" dataKey="upper_bound"    stroke="none" fill="#6366f120" name="Upper Bound" />
                <Area type="monotone" dataKey="projected_qty"  stroke="#6366f1" strokeWidth={2.5} fill={`url(#fc-${p.product_id})`} name="Projected" />
                <Line type="monotone" dataKey="lower_bound"   stroke="#6366f160" strokeWidth={1} strokeDasharray="4 2" dot={false} name="Lower Bound" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      ))}

      {/* Forecast Table */}
      <SectionCard>
        <ExplainHeader title="Next 30 Days" subtitle="How much you will probably sell" explain="forecast.products" />
        {forecastLoading ? <LoadingSkeleton rows={5} /> : (
          <table className="w-full text-sm">
            <thead className="bg-muted/20">
              <tr>
                {['Product', 'Category', 'Avg Daily Qty', 'Active Days', 'Projected 30d', 'Suggested Stock'].map(h => (
                  <th key={h} className="px-5 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {(forecast?.forecast ?? []).map(f => (
                <tr key={f.product_id} className="hover:bg-muted/10">
                  <td className="px-5 py-3 text-xs font-medium">{f.product_name}</td>
                  <td className="px-5 py-3 text-xs text-muted-foreground">{f.category || '—'}</td>
                  <td className="px-5 py-3 text-xs">{f.avg_daily_qty.toFixed(1)}</td>
                  <td className="px-5 py-3 text-xs">{f.days_with_sales}</td>
                  <td className="px-5 py-3 text-xs font-bold">{(f.avg_daily_qty * 30).toFixed(0)}</td>
                  <td className="px-5 py-3 text-xs font-bold text-primary">{f.suggested_stock}</td>
                </tr>
              ))}
              {!forecast?.forecast?.length && (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-sm text-muted-foreground">Insufficient sales history for forecasting.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </SectionCard>

      <SectionCard>
        <ExplainHeader title="Forecast Insights" />
        <InsightPanel insights={forecast?.insights ?? []} loading={forecastLoading} />
      </SectionCard>
    </div>
  );

  const RENDERERS: Record<TabId, () => React.ReactNode> = {
    overview:     renderOverview,
    sales:        renderSales,
    inventory:    renderInventory,
    customers:    renderCustomers,
    profit:       renderProfit,
    suppliers:    renderSuppliers,
    basket:       renderBasket,
    transactions: renderTransactions,
    time:         renderTime,
    pricing:      renderPricing,
    discounts:    renderDiscounts,
    forecast:     renderForecast,
  };

  return (
    <div className="space-y-6 pb-16">
      <PageHeader
        title="Analytics & Intelligence"
        description="Comprehensive business insights across sales, inventory, customers, and more."
        breadcrumbs={[{ label: 'Analytics' }]}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {/* Period switcher */}
            <div className="flex items-center gap-1 p-1 bg-muted/30 rounded-xl border border-border/40">
              {(['week', 'month', 'quarter', 'year'] as const).map(p => (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all',
                    period === p ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {p}
                </button>
              ))}
            </div>

            {/* Group by */}
            <div className="flex items-center gap-1 p-1 bg-muted/30 rounded-xl border border-border/40">
              {(['day', 'week', 'month'] as const).map(g => (
                <button
                  key={g}
                  onClick={() => setGroupBy(g)}
                  className={cn(
                    'px-2.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all',
                    groupBy === g ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
        }
      />

      {/* Tab Nav */}
      <div className="overflow-x-auto -mx-1 px-1">
        <div className="flex items-center gap-1 bg-muted/20 p-1 rounded-2xl border border-border/30 w-max min-w-full">
          {TABS.map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                className={cn(
                  'flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all whitespace-nowrap',
                  active
                    ? 'bg-primary text-white'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/40',
                )}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab content */}
      <div className="min-h-[400px]">
        <ExplainProvider view={view}>
          <div className="space-y-6">
            <ExplainScreen />
            {RENDERERS[activeTab]?.()}
          </div>
        </ExplainProvider>
      </div>
    </div>
  );
}
