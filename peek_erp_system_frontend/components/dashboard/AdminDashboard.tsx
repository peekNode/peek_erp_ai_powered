'use client';

import Link from 'next/link';
import { useCurrencySymbol } from '@/hooks/useCurrencySymbol';
import { useQuery } from '@tanstack/react-query';
import { analyticsService } from '@/services/analytics.service';
import { useRealtimeDashboard } from '@/hooks/useRealtimeDashboard';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageContainer } from '@/components/ui/PageContainer';
import { StatsCard } from '@/components/ui/StatsCard';
import { useBusinessStore } from '@/store/business.store';
import {
  ShoppingCart, Package, Truck, AlertTriangle,
  TrendingUp, DollarSign, Clock, CheckCircle,
  ArrowUpRight, ArrowDownRight, Activity, Calendar
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, AreaChart, Area
} from 'recharts';
import { cn } from '@/utils/cn';
import { Button } from '@/components/ui/Button';
import { motion, AnimatePresence } from 'framer-motion';

export function AdminDashboard() {
  const currency = useCurrencySymbol();
  const { activeBusiness, activeBranch } = useBusinessStore();
  useRealtimeDashboard();

  const { data: stats, isLoading } = useQuery({
    queryKey: ['analytics', 'admin', activeBusiness?.uuid, activeBranch?.uuid],
    queryFn: () => analyticsService.getDashboardStats({ branchId: activeBranch?.uuid }),
    refetchInterval: 30_000,
  });

  const { data: revenue = [] } = useQuery({
    queryKey: ['analytics', 'revenue-weekly', activeBranch?.uuid],
    queryFn: () => analyticsService.getRevenueTrend({ period: 'week', branchId: activeBranch?.uuid }),
  });

  return (
    <div className="space-y-10 pb-12">
      <PageHeader
        title="Operational Dashboard"
        description={`Managing ${activeBranch?.name ?? 'Headquarters'} node — Unified branch oversight and real-time retail orchestration.`}
        breadcrumbs={[{ label: 'Operations' }]}
        actions={
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" className="gap-2 rounded-xl border-border/60 bg-muted/20">
               <Calendar className="w-3.5 h-3.5" />
               Today: {new Date().toLocaleDateString([], { month: 'short', day: 'numeric' })}
            </Button>
            <Link href="/analytics" className="inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-primary text-primary-foreground text-sm font-medium shadow-lg shadow-primary/20 hover:bg-primary/90 transition-colors">
               Analytics
               <Activity className="w-3.5 h-3.5" />
            </Link>
          </div>
        }
      />

      {/* KPI Cards Grid */}
      <div className="dashboard-grid">
        <StatsCard
          title="Today's Revenue"
          value={stats?.todayRevenue ?? 0}
          icon={DollarSign}
          prefix={currency}
          iconColor="text-emerald-400"
          loading={isLoading}
        />
        <StatsCard
          title="Orders Processed"
          value={stats?.todaySales ?? 0}
          icon={ShoppingCart}
          iconColor="text-blue-400"
          loading={isLoading}
        />
        <StatsCard
          title="Pending Shipments"
          value={stats?.pendingPurchases ?? 0}
          icon={Truck}
          iconColor="text-amber-400"
          loading={isLoading}
        />
        <StatsCard
          title="Inventory Alerts"
          value={stats?.lowStockItems ?? 0}
          icon={AlertTriangle}
          iconColor="text-rose-400"
          loading={isLoading}
        />
      </div>

      {/* Main Content Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Weekly Revenue Area Chart */}
        <div className="lg:col-span-8 glass-card rounded-[2rem] p-8 border-border/40 relative group overflow-hidden">
          <div className="flex items-center justify-between mb-10">
            <div className="flex items-center gap-3">
               <div className="p-3 bg-primary/10 rounded-2xl border border-primary/20 transition-all group-hover:scale-110">
                  <TrendingUp className="w-5 h-5 text-primary" />
               </div>
               <div>
                  <h3 className="text-lg font-bold font-display tracking-tight leading-tight">Weekly Throughput</h3>
                  <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-1 opacity-60">Rolling 7-Day Performance</p>
               </div>
            </div>
          </div>
          
          <div className="h-80 w-full">
            {revenue.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenue} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="admin-rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border) / 0.3)" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground) / 0.5)" fontSize={10} fontWeight="bold" tickLine={false} axisLine={false} dy={10} />
                <YAxis stroke="hsl(var(--muted-foreground) / 0.5)" fontSize={10} fontWeight="bold" tickLine={false} axisLine={false} tickFormatter={(v) => `${currency}${(v / 1000).toFixed(1)}k`} />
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
                <Area type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" strokeWidth={3} fill="url(#admin-rev)" />
              </AreaChart>
            </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">No weekly revenue data available.</div>
            )}
          </div>
        </div>

        {/* Operational Task List */}
        <div className="lg:col-span-4 glass-card rounded-[2rem] p-8 border-border/40 bg-card/60 backdrop-blur-xl group">
           <div className="flex items-center gap-3 mb-8">
              <div className="p-3 bg-amber-500/10 rounded-2xl border border-amber-500/20 transition-all group-hover:scale-110">
                 <CheckCircle className="w-5 h-5 text-amber-500" />
              </div>
              <div>
                <h3 className="text-lg font-bold font-display tracking-tight leading-tight">Branch Priorities</h3>
                <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-1 opacity-60">Immediate Attention Required</p>
              </div>
           </div>
           
           <div className="space-y-4">
              {[
                { label: 'Sales Processed', value: stats?.todaySales?.toString() ?? '0', icon: ShoppingCart, color: 'text-blue-400', note: 'Orders finalized today' },
                { label: 'Pending Logistics', value: stats?.pendingPurchases?.toString() ?? '0', icon: Truck, color: 'text-amber-400', note: 'Awaiting fulfillment' },
                { label: 'Inventory Alert', value: stats?.lowStockItems?.toString() ?? '0', icon: AlertTriangle, color: 'text-rose-400', note: 'Restock required' },
                { label: 'Monthly Volume', value: `${currency}${((stats?.totalRevenue ?? 0) / 1000).toFixed(1)}k`, icon: DollarSign, color: 'text-emerald-400', note: 'Last 30 days' },
              ].map((item, i) => (
                <div key={i} className="flex items-center justify-between p-4 rounded-2xl bg-muted/20 border border-transparent hover:border-border/40 hover:bg-muted/40 transition-all group/item">
                   <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-background border border-border/60 flex items-center justify-center group-hover/item:bg-primary/10 transition-all shadow-sm">
                         <item.icon className={cn("w-5 h-5", item.color)} />
                      </div>
                      <div>
                         <p className="text-[11px] font-bold uppercase tracking-widest leading-none group-hover/item:text-primary transition-colors">{item.label}</p>
                         <p className="text-[9px] text-muted-foreground mt-1.5 font-medium opacity-70">{item.note}</p>
                      </div>
                   </div>
                   <span className="text-sm font-bold tracking-tight">{item.value}</span>
                </div>
              ))}
           </div>

           <Link href="/reports" className="flex items-center justify-center w-full mt-8 rounded-2xl h-12 border border-border/60 text-muted-foreground hover:text-primary hover:border-primary transition-all gap-2 text-[10px] font-bold uppercase tracking-widest shadow-sm">
              Open Reports <Clock className="w-3.5 h-3.5" />
           </Link>
        </div>
      </div>
    </div>
  );
}
