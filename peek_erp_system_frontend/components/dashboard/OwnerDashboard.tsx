'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ROUTES } from '@/constants/routes';
import { useCurrencySymbol } from '@/hooks/useCurrencySymbol';
import { useQuery } from '@tanstack/react-query';
import { analyticsService } from '@/services/analytics.service';
import { useRealtimeDashboard } from '@/hooks/useRealtimeDashboard';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageContainer } from '@/components/ui/PageContainer';
import { StatsCard } from '@/components/ui/StatsCard';
import { useBusinessStore } from '@/store/business.store';
import {
  TrendingUp, DollarSign, ShoppingCart, Users,
  Package, Download, Calendar, ArrowUpRight, ArrowDownRight,
  Activity, BarChart3, PieChart as PieIcon, Layers, Globe, AlertTriangle
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, Legend
} from 'recharts';
import { cn } from '@/utils/cn';
import { Button } from '@/components/ui/Button';
import { motion, AnimatePresence } from 'framer-motion';

const PIE_COLORS = ['hsl(var(--primary))', '#10b981', '#f59e0b', '#ec4899', '#3b82f6'];

export function OwnerDashboard() {
  const currency = useCurrencySymbol();
  const { activeBusiness } = useBusinessStore();
  useRealtimeDashboard();
  const [quarterly, setQuarterly] = useState(false);
  const [series, setSeries] = useState<'revenue' | 'profit'>('revenue');
  const range = useMemo(() => {
    const start = new Date();
    start.setDate(start.getDate() - (quarterly ? 89 : 29));
    return { startDate: start.toISOString().slice(0, 10) };
  }, [quarterly]);

  const { data: stats, isLoading } = useQuery({
    queryKey: ['analytics', 'owner', activeBusiness?.uuid, range.startDate],
    queryFn: () => analyticsService.getDashboardStats(range),
    enabled: !!activeBusiness,
    refetchInterval: 60_000,
  });

  const { data: revenue = [] } = useQuery({
    queryKey: ['analytics', 'revenue', activeBusiness?.uuid, range.startDate],
    queryFn: () => analyticsService.getRevenueTrend(range),
    enabled: !!activeBusiness,
  });

  const { data: branches = [] } = useQuery({
    queryKey: ['analytics', 'branches', activeBusiness?.uuid, range.startDate],
    queryFn: () => analyticsService.getBranchPerformance(range),
    enabled: !!activeBusiness,
  });

  const { data: topProducts = [] } = useQuery({
    queryKey: ['analytics', 'top-products', activeBusiness?.uuid, range.startDate],
    queryFn: () => analyticsService.getTopProducts(5, range),
    enabled: !!activeBusiness,
  });

  const chartData = revenue;
  const branchData = branches;
  const topTotal = topProducts.reduce((s, p) => s + p.revenue, 0);
  const productPieData = topProducts.map((p, i) => ({
    name: p.name,
    value: p.revenue,
    color: PIE_COLORS[i % PIE_COLORS.length],
  }));

  return (
    <div className="space-y-10 pb-12">
      <PageHeader
        title="Business Intelligence"
        description={`Real-time performance metrics and consolidated analytics for ${activeBusiness?.name || 'your enterprise'}.`}
        breadcrumbs={[{ label: 'Intelligence' }]}
        actions={
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" className="gap-2 rounded-xl" onClick={() => setQuarterly((q) => !q)}>
              <Calendar className="w-4 h-4" />
              {quarterly ? 'Last 30 Days' : 'Quarterly View'}
            </Button>
            <Link
              href={ROUTES.DASHBOARD.REPORTS}
              className="inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-primary text-primary-foreground text-sm font-medium shadow-lg shadow-primary/20 hover:bg-primary/90 transition-colors"
            >
              <Download className="w-4 h-4" />
              Reports
            </Link>
          </div>
        }
      />

      {/* KPI Cards Grid */}
      <div className="dashboard-grid">
        <StatsCard
          title="Consolidated Revenue"
          value={stats?.totalRevenue ?? 0}
          change={stats?.totalRevenueChange}
          icon={DollarSign}
          prefix={currency}
          iconColor="text-emerald-400"
          loading={isLoading}
        />
        <StatsCard
          title="Active Retail Orders"
          value={stats?.totalSales ?? 0}
          change={stats?.totalSalesChange}
          icon={ShoppingCart}
          iconColor="text-blue-400"
          loading={isLoading}
        />
        <StatsCard
          title="Unique Customers"
          value={stats?.totalCustomers ?? 0}
          change={stats?.totalCustomersChange}
          icon={Users}
          iconColor="text-indigo-400"
          loading={isLoading}
        />
        <StatsCard
          title="Critical Stock Alerts"
          value={stats?.lowStockItems ?? 0}
          icon={Package}
          iconColor="text-rose-400"
          loading={isLoading}
        />
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Revenue Area Chart */}
        <div className="lg:col-span-8 glass-card rounded-[2rem] p-8 border-border/40 relative group overflow-hidden">
          <div className="flex items-center justify-between mb-10">
            <div className="flex items-center gap-3">
               <div className="p-3 bg-primary/10 rounded-2xl border border-primary/20 transition-all group-hover:scale-110">
                  <BarChart3 className="w-5 h-5 text-primary" />
               </div>
               <div>
                  <h3 className="text-lg font-bold font-display tracking-tight leading-tight">Revenue Trend</h3>
                  <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-1 opacity-60">All Branches</p>
               </div>
            </div>
            <div className="flex items-center gap-2 bg-muted/40 p-1 rounded-xl border border-border/40">
               {(['revenue', 'profit'] as const).map((key) => (
                 <button
                   key={key}
                   onClick={() => setSeries(key)}
                   className={cn(
                     'px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-widest border',
                     series === key
                       ? 'bg-background text-primary shadow-sm border-border/40'
                       : 'border-transparent text-muted-foreground hover:text-foreground',
                   )}
                 >
                   {key}
                 </button>
               ))}
            </div>
          </div>
          
          <div className="h-80 w-full">
            {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="owner-revenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border) / 0.3)" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground) / 0.5)" fontSize={10} fontWeight="bold" tickLine={false} axisLine={false} dy={10} />
                <YAxis stroke="hsl(var(--muted-foreground) / 0.5)" fontSize={10} fontWeight="bold" tickLine={false} axisLine={false} tickFormatter={(v) => `${currency}${(v / 1000).toFixed(0)}k`} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'hsl(var(--popover) / 0.8)', 
                    borderRadius: '16px', 
                    border: '1px solid hsl(var(--border) / 0.4)',
                    backdropFilter: 'blur(12px)',
                    WebkitBackdropFilter: 'blur(12px)',
                    boxShadow: '0 20px 40px -12px rgba(0,0,0,0.5)',
                    fontSize: '12px',
                    fontWeight: 'bold'
                  }}
                  cursor={{ stroke: 'hsl(var(--primary))', strokeWidth: 2, strokeDasharray: '4 4' }}
                />
                <Area type="monotone" dataKey={series} stroke="hsl(var(--primary))" strokeWidth={3} fill="url(#owner-revenue)" />
              </AreaChart>
            </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">No revenue trend data available.</div>
            )}
          </div>
        </div>

        {/* Sector Mix Pie Chart */}
        <div className="lg:col-span-4 glass-card rounded-[2rem] p-8 border-border/40 bg-card/60 backdrop-blur-xl flex flex-col group">
          <div className="flex items-center gap-3 mb-8">
             <div className="p-3 bg-amber-500/10 rounded-2xl border border-amber-500/20 transition-all group-hover:scale-110">
                <PieIcon className="w-5 h-5 text-amber-500" />
             </div>
             <div>
                <h3 className="text-lg font-bold font-display tracking-tight leading-tight">Top Products</h3>
                <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-1 opacity-60">Share of Top 5 Revenue</p>
             </div>
          </div>
          
          <div className="flex-1 min-h-[240px]">
            {productPieData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie 
                  data={productPieData} 
                  cx="50%" cy="50%" 
                  innerRadius={70} 
                  outerRadius={95} 
                  paddingAngle={8} 
                  dataKey="value"
                >
                  {productPieData.map((entry, index) => (
                    <Cell key={index} fill={entry.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'hsl(var(--popover) / 0.8)', 
                    borderRadius: '12px', 
                    border: '1px solid hsl(var(--border) / 0.4)',
                    backdropFilter: 'blur(12px)',
                    fontSize: '11px',
                    fontWeight: 'bold'
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">No product sales in this period.</div>
            )}
          </div>
          
          <div className="mt-6 space-y-3">
            {productPieData.map((cat, i) => (
              <div key={i} className="flex items-center justify-between group/item cursor-default">
                <div className="flex items-center gap-3">
                  <div className="w-2.5 h-2.5 rounded-full ring-2 ring-background shadow-md transition-transform group-hover/item:scale-125" style={{ backgroundColor: cat.color }} />
                  <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground group-hover/item:text-foreground transition-colors">{cat.name}</span>
                </div>
                <span className="text-xs font-bold text-foreground">{topTotal ? ((cat.value / topTotal) * 100).toFixed(1) : 0}%</span>
              </div>
            ))}
            {productPieData.length === 0 && (
              <div className="text-sm text-muted-foreground">No product revenue breakdown available.</div>
            )}
          </div>
        </div>
      </div>

      {/* Branch Performance Section */}
      <div className="glass-card rounded-[2.5rem] p-8 border-border/40 relative group">
          <div className="flex items-center justify-between mb-10">
             <div className="flex items-center gap-3">
                <div className="p-3 bg-blue-500/10 rounded-2xl border border-blue-500/20 transition-all group-hover:scale-110">
                   <Layers className="w-5 h-5 text-blue-500" />
                </div>
                <div>
                   <h3 className="text-lg font-bold font-display tracking-tight leading-tight">Branch Node Performance</h3>
                   <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-1 opacity-60">Localized Revenue Contribution</p>
                </div>
             </div>
             <Link href={ROUTES.DASHBOARD.ANALYTICS} className="inline-flex items-center h-9 px-3 rounded-xl border border-border text-sm font-medium gap-2 hover:bg-muted transition-colors">
                <Globe className="w-4 h-4" /> Full Analytics
             </Link>
          </div>
          
          <div className="h-72 w-full">
            {branchData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branchData} layout="vertical" barGap={20} margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border) / 0.3)" />
                <XAxis type="number" stroke="hsl(var(--muted-foreground) / 0.5)" fontSize={10} fontWeight="bold" tickLine={false} axisLine={false} tickFormatter={(v) => `${currency}${(v / 1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="branchName" stroke="hsl(var(--muted-foreground) / 0.5)" fontSize={10} fontWeight="bold" tickLine={false} axisLine={false} width={120} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'hsl(var(--popover) / 0.8)', 
                    borderRadius: '12px', 
                    border: '1px solid hsl(var(--border) / 0.4)',
                    backdropFilter: 'blur(12px)',
                    fontSize: '11px',
                    fontWeight: 'bold'
                  }}
                  cursor={{ fill: 'hsl(var(--muted))', opacity: 0.1 }}
                />
                <Bar 
                  dataKey="revenue" 
                  fill="hsl(var(--primary))" 
                  radius={[0, 12, 12, 0]} 
                  barSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">No branch performance data available.</div>
            )}
          </div>
      </div>

      {/* Audit Insight Footer */}
      <motion.div 
        whileHover={{ scale: 1.01 }}
        className="p-8 rounded-[2.5rem] bg-gradient-to-br from-primary/5 to-transparent border border-primary/10 flex flex-col md:flex-row items-center justify-between gap-8 relative overflow-hidden group shadow-sm"
      >
          <div className="flex items-center gap-6 relative z-10">
             <div className="w-16 h-16 rounded-[2rem] bg-background border border-primary/20 flex items-center justify-center shadow-xl group-hover:rotate-12 transition-all">
                <Activity className="w-8 h-8 text-primary group-hover:scale-110 transition-all" />
             </div>
             <div className="space-y-1">
                <h4 className="text-lg font-bold font-display tracking-tight text-primary">Needs Attention</h4>
                <p className="text-sm text-balance max-w-lg font-medium text-muted-foreground leading-relaxed opacity-80">
                   {stats?.lowStockItems ?? 0} products are at or below their low-stock level across your branches, and{' '}
                   {stats?.pendingPurchases ?? 0} purchase orders are waiting to be received.
                </p>
             </div>
          </div>
          <Link href={ROUTES.BUSINESS.INVENTORY} className="inline-flex items-center h-12 px-8 rounded-2xl border border-primary/30 text-primary hover:bg-primary/5 hover:border-primary relative z-10 font-bold uppercase tracking-widest text-[10px] gap-2 shadow-sm transition-all">
             Review Stock <ArrowUpRight className="w-4 h-4" />
          </Link>
          
          <div className="absolute right-[-5rem] top-[-5rem] w-48 h-48 bg-primary/5 rounded-full blur-[60px] group-hover:bg-primary/10 transition-all opacity-40 pointer-events-none" />
      </motion.div>
    </div>
  );
}
