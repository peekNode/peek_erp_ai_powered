'use client';

import { useCurrencySymbol } from '@/hooks/useCurrencySymbol';
import { useQuery } from '@tanstack/react-query';
import { analyticsService } from '@/services/analytics.service';
import { useRealtimeDashboard } from '@/hooks/useRealtimeDashboard';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageContainer } from '@/components/ui/PageContainer';
import { StatsCard } from '@/components/ui/StatsCard';
import { useBusinessStore } from '@/store/business.store';
import {
  ShoppingCart, Package, DollarSign, AlertTriangle,
  Users, TrendingUp, GitBranch, ArrowUpRight,
  LayoutGrid, History, Settings, ExternalLink,
  Activity
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import { cn } from '@/utils/cn';
import { Button } from '@/components/ui/Button';
import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';

export function BranchManagerDashboard() {
  const currency = useCurrencySymbol();
  const { activeBranch } = useBusinessStore();
  useRealtimeDashboard();

  const { data: stats, isLoading } = useQuery({
    queryKey: ['analytics', 'branch', activeBranch?.uuid],
    queryFn: () => analyticsService.getDashboardStats({ branchId: activeBranch?.uuid }),
    enabled: !!activeBranch,
    refetchInterval: 30_000,
  });

  const { data: topProducts = [] } = useQuery({
    queryKey: ['analytics', 'branch-products', activeBranch?.uuid],
    queryFn: () => analyticsService.getTopProducts(5, { branchId: activeBranch?.uuid }),
    enabled: !!activeBranch,
  });

  // Share of the branch's products that are above their low-stock level
  const { data: stockAnalysis } = useQuery({
    queryKey: ['analytics', 'branch-stock', activeBranch?.uuid],
    queryFn: () => analyticsService.getInventoryAnalysis({ branchId: activeBranch?.uuid }),
    enabled: !!activeBranch,
  });
  const productCount = stockAnalysis?.stock_levels?.length ?? 0;
  const stockHealth = productCount
    ? Math.max(0, Math.round((1 - (stats?.lowStockItems ?? 0) / productCount) * 100))
    : 0;

  const productChartData = topProducts.map((p) => ({
    name: p.name.slice(0, 12),
    revenue: p.revenue,
    qty: (p as any).quantitySold ?? (p as any).quantity_sold ?? 0,
  }));

  return (
    <div className="space-y-10 pb-12">
      <PageHeader
        title={`${activeBranch?.name ?? 'Branch'} Operations`}
        description="Localized branch performance tracking and real-time operational orchestration."
        breadcrumbs={[{ label: 'Local Node' }]}
        actions={
          <div className="flex items-center gap-3">
             <div className="flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-muted/30 border border-border/40 backdrop-blur-md shadow-sm transition-all group hover:bg-muted/50 cursor-pointer">
                <GitBranch className="w-4 h-4 text-primary group-hover:scale-110 transition-transform" />
                <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-foreground">{activeBranch?.name ?? 'Headquarters'}</span>
             </div>
             <Link href="/reports" className="inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-primary text-primary-foreground text-sm font-medium shadow-lg shadow-primary/20 hover:bg-primary/90 transition-colors">
                Reports <ExternalLink className="w-3.5 h-3.5" />
             </Link>
          </div>
        }
      />

      {/* KPI Cards Grid */}
      <div className="dashboard-grid">
        <StatsCard
          title="Revenue, 30 Days"
          value={stats?.totalRevenue ?? 0}
          change={stats?.totalRevenueChange}
          icon={DollarSign}
          prefix={currency}
          iconColor="text-emerald-400"
          loading={isLoading}
        />
        <StatsCard
          title="Retail Orders Today"
          value={stats?.todaySales ?? 0}
          icon={ShoppingCart}
          iconColor="text-blue-400"
          loading={isLoading}
        />
        <StatsCard
          title="Customers, 30 Days"
          value={stats?.totalCustomers ?? 0}
          change={stats?.totalCustomersChange}
          icon={Users}
          iconColor="text-indigo-400"
          loading={isLoading}
        />
        <StatsCard
          title="Inventory Critical"
          value={stats?.lowStockItems ?? 0}
          icon={AlertTriangle}
          iconColor="text-rose-400"
          loading={isLoading}
        />
      </div>

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Top Products Bar Chart */}
        <div className="lg:col-span-8 glass-card rounded-[2rem] p-8 border-border/40 relative group overflow-hidden">
          <div className="flex items-center gap-3 mb-10">
             <div className="p-3 bg-primary/10 rounded-2xl border border-primary/20 transition-all group-hover:scale-110">
                <TrendingUp className="w-5 h-5 text-primary" />
             </div>
             <div>
                <h3 className="text-lg font-bold font-display tracking-tight leading-tight">Branch Revenue Drivers</h3>
                <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-1 opacity-60">High-Volume Inventory Performance</p>
             </div>
          </div>
          
          <div className="h-80 w-full">
            {productChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={productChartData} barSize={48} margin={{ bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border) / 0.3)" />
                <XAxis dataKey="name" stroke="hsl(var(--muted-foreground) / 0.5)" fontSize={10} fontWeight="bold" tickLine={false} axisLine={false} dy={10} />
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
                  cursor={{ fill: 'hsl(var(--muted))', opacity: 0.1 }}
                />
                <Bar 
                  dataKey="revenue" 
                  fill="hsl(var(--primary))" 
                  radius={[12, 12, 0, 0]} 
                />
              </BarChart>
            </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">No top product data available.</div>
            )}
          </div>
        </div>

        {/* Quick Launchpad */}
        <div className="lg:col-span-4 glass-card rounded-[2rem] p-8 border-border/40 bg-card/60 backdrop-blur-xl group">
           <div className="flex items-center gap-3 mb-8">
              <div className="p-3 bg-amber-500/10 rounded-2xl border border-amber-500/20 transition-all group-hover:scale-110">
                 <LayoutGrid className="w-5 h-5 text-amber-500" />
              </div>
              <div>
                <h3 className="text-lg font-bold font-display tracking-tight leading-tight">Global Launchpad</h3>
                <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-1 opacity-60">Instant Resource Access</p>
              </div>
           </div>
           
           <div className="grid grid-cols-2 gap-4">
              {[
                { label: 'POS Terminal', icon: ShoppingCart, href: '/sales', color: 'text-primary' },
                { label: 'Inventory', icon: Package, href: '/inventory', color: 'text-amber-500' },
                { label: 'Finance', icon: History, href: '/finance', color: 'text-indigo-500' },
                { label: 'Local Settings', icon: Settings, href: '/settings', color: 'text-muted-foreground' },
              ].map((action, i) => (
                <Link
                  key={i}
                  href={action.href}
                  className="flex flex-col items-center justify-center gap-4 p-6 rounded-[2rem] bg-muted/20 border border-transparent hover:border-border/40 hover:bg-muted/40 transition-all hover:scale-[1.05] active:scale-[0.95] group/item shadow-sm"
                >
                  <div className="p-3 bg-card rounded-2xl border border-border/60 shadow-sm group-hover/item:scale-110 group-hover/item:text-primary transition-all">
                    <action.icon className={cn("w-6 h-6", action.color)} />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-center group-hover/item:text-foreground transition-colors">{action.label}</span>
                </Link>
              ))}
           </div>

           <div className="mt-8 p-6 bg-primary/5 rounded-[2rem] border border-primary/10 flex items-center gap-5 relative overflow-hidden group/audit">
              <div className="flex-1 relative z-10">
                 <p className="text-[10px] font-bold uppercase tracking-widest text-primary leading-none mb-2 opacity-80">Local Stock Health</p>
                 <div className="flex items-center gap-3">
                    <div className="h-2 flex-1 bg-muted/40 rounded-full overflow-hidden border border-border/20 shadow-inner">
                       <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${stockHealth}%` }}
                        transition={{ duration: 1, ease: 'easeOut' }}
                        className="h-full bg-primary rounded-full shadow-[0_0_10px_rgba(var(--primary-rgb),0.5)]" 
                       />
                    </div>
                    <span className="text-[11px] font-bold text-foreground">{stockHealth}%</span>
                 </div>
              </div>
              <Activity className="w-5 h-5 text-primary opacity-40 relative z-10 animate-pulse" />
              <div className="absolute right-0 top-0 bottom-0 w-1/2 bg-gradient-to-l from-primary/5 to-transparent pointer-events-none" />
           </div>
        </div>
      </div>
    </div>
  );
}
