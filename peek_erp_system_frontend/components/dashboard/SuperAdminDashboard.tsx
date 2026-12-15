'use client';

import { useCurrencySymbol } from '@/hooks/useCurrencySymbol';
import { useQuery } from '@tanstack/react-query';
import { analyticsService } from '@/services/analytics.service';
import { StatsCard } from '@/components/ui/StatsCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { useRealtimeDashboard } from '@/hooks/useRealtimeDashboard';
import {
  Building2, Users, TrendingUp, DollarSign,
  Activity, AlertCircle, Globe, Zap
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, BarChart, Bar, Legend
} from 'recharts';
import { useBusinessStore } from '@/store/business.store';

const CHART_STYLE = {
  contentStyle: {
    backgroundColor: 'hsl(222 28% 9%)',
    border: '1px solid hsl(220 22% 18%)',
    borderRadius: '12px',
  },
  itemStyle: { color: '#fff' },
};

export function SuperAdminDashboard() {
  const currency = useCurrencySymbol();
  const { availableBusinesses } = useBusinessStore();
  
  // 🚀 Mount WebSocket real-time data ingestion
  useRealtimeDashboard();

  const { data: stats, isLoading } = useQuery({
    queryKey: ['analytics', 'super-admin'],
    queryFn: () => analyticsService.getDashboardStats(),
    // Real-time hook now manages cache updates natively, polling disabled
  });

  const { data: revenue = [] } = useQuery({
    queryKey: ['analytics', 'revenue'],
    queryFn: () => analyticsService.getRevenueTrend({ period: 'month' }),
  });

  return (
    <div className="space-y-10 pb-12">
      <PageHeader
        title="System Overview"
        description="Platform-wide metrics and health across all active businesses and branches."
        breadcrumbs={[{ label: 'Analytics' }]}
        actions={
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 shadow-sm transition-all">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
            <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest">Live Metrics Feed</span>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="dashboard-grid">
        {isLoading ? (
          [1, 2, 3, 4].map((i) => <div key={i} className="glass-card h-40 rounded-[2rem] animate-pulse" />)
        ) : (
          <>
            <StatsCard
              title="Total Businesses"
              value={stats?.totalBusinesses ?? availableBusinesses.length}
              icon={Building2}
              iconColor="text-violet-400"
              style={{ animationDelay: '0ms' }}
            />
            <StatsCard
              title="Total Sales"
              value={stats?.totalSales ?? 0}
              icon={Users}
              iconColor="text-blue-400"
              style={{ animationDelay: '100ms' }}
            />
            <StatsCard
              title="System Revenue"
              value={((stats?.totalRevenue ?? 0) / 1000).toFixed(1)}
              suffix="k"
              prefix={currency}
              change={stats?.totalRevenueChange}
              icon={DollarSign}
              iconColor="text-emerald-400"
              style={{ animationDelay: '200ms' }}
            />
            <StatsCard
              title="Today Orders"
              value={stats?.todaySales ?? 0}
              icon={Zap}
              iconColor="text-amber-400"
              style={{ animationDelay: '300ms' }}
            />
          </>
        )}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Revenue Chart */}
        <div className="lg:col-span-8 glass-card rounded-[2rem] p-8 border-border/40 relative overflow-hidden group">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h3 className="text-lg font-bold font-display tracking-tight">Platform Growth</h3>
              <p className="text-xs text-muted-foreground mt-1 uppercase tracking-widest font-bold opacity-60">Revenue vs Operating Expenses</p>
            </div>
            <div className="flex items-center gap-2 p-1 bg-muted/40 rounded-xl border border-border/40">
               <button className="px-3 py-1 text-[10px] font-bold bg-background text-primary rounded-lg shadow-sm">Monthly</button>
               <button className="px-3 py-1 text-[10px] font-bold text-muted-foreground">Yearly</button>
            </div>
          </div>
          
          <div className="h-[320px] w-full">
            {revenue.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenue} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="revenue-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border) / 0.3)" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground) / 0.5)" fontSize={10} tickLine={false} axisLine={false} dy={10} />
                <YAxis stroke="hsl(var(--muted-foreground) / 0.5)" fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => `${currency}${(v / 1000).toFixed(0)}k`} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'hsl(var(--popover) / 0.8)', 
                    borderRadius: '16px', 
                    border: '1px solid hsl(var(--border) / 0.4)',
                    backdropFilter: 'blur(12px)',
                    WebkitBackdropFilter: 'blur(12px)',
                    boxShadow: '0 20px 40px -12px rgba(0,0,0,0.5)'
                  }}
                  itemStyle={{ fontSize: '12px', fontWeight: 'bold' }}
                />
                <Area type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" strokeWidth={3} fill="url(#revenue-grad)" name="Gross Revenue" />
                <Area type="monotone" dataKey="expenses" stroke="hsl(var(--destructive))" strokeWidth={2} strokeDasharray="5 5" fill="none" name="Expenses" />
              </AreaChart>
            </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">No revenue data available.</div>
            )}
          </div>
        </div>

        {/* Registered Businesses List - Modernized */}
        <div className="lg:col-span-4 glass-card rounded-[2rem] p-8 border-border/40 bg-card/60 backdrop-blur-xl">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-lg font-bold font-display tracking-tight">Active Clients</h3>
            <div className="p-2 rounded-xl bg-muted/40 border border-border/40">
               <Globe className="w-4 h-4 text-muted-foreground" />
            </div>
          </div>
          
          <div className="space-y-4">
            {availableBusinesses.slice(0, 6).map((biz, i) => (
              <div key={biz.uuid} className="group flex items-center gap-4 p-4 rounded-2xl bg-muted/20 border border-transparent hover:border-border/40 hover:bg-muted/40 transition-all duration-300">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shadow-inner">
                  {biz.name[0]}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold truncate group-hover:text-primary transition-colors">{biz.name}</p>
                  <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider truncate mt-0.5">{biz.email}</p>
                </div>
                <div className={`text-[9px] font-bold px-2.5 py-1 rounded-full uppercase tracking-widest ${biz.status === 'ACTIVE' ? 'status-active' : 'status-inactive'}`}>
                  {biz.status}
                </div>
              </div>
            ))}
            
            {availableBusinesses.length > 6 && (
               <button className="w-full py-3 mt-4 text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground hover:text-primary transition-colors border-t border-border/20">
                  View All {availableBusinesses.length} Entities
               </button>
            )}

            {availableBusinesses.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 text-center opacity-40">
                <Building2 className="w-12 h-12 mb-4 stroke-1" />
                <p className="text-xs font-bold uppercase tracking-widest">No Active Businesses</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
