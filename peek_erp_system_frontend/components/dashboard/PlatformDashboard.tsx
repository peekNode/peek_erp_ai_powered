'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Building2, Users, ShieldCheck, CreditCard, KeyRound, Settings, ArrowRight } from 'lucide-react';
import { StatsCard } from '@/components/ui/StatsCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { businessService } from '@/services/business.service';
import { userService } from '@/services/user.service';
import { rbacService } from '@/services/rbac.service';
import { listSubscriptionPlans } from '@/services/subscription.service';
import { BusinessesNeedingAttention } from '@/components/subscription/BusinessesNeedingAttention';
import { ROUTES } from '@/constants/routes';

/**
 * Home for platform accounts (system / super admin / admin).
 * Platform roles run the system — businesses, users, roles & permissions, settings and
 * subscriptions — and never business operations, so no sales/stock analytics here.
 */
export function PlatformDashboard() {
  const businesses = useQuery({ queryKey: ['platform', 'businesses'], queryFn: businessService.getBusinesses });
  const users = useQuery({ queryKey: ['platform', 'users'], queryFn: () => userService.getUsers({ limit: 100 }) });
  const roles = useQuery({ queryKey: ['platform', 'roles'], queryFn: () => rbacService.getRoles() });
  const plans = useQuery({ queryKey: ['platform', 'plans'], queryFn: listSubscriptionPlans });

  const loading = businesses.isLoading || users.isLoading || roles.isLoading || plans.isLoading;
  const customRoles = (roles.data || []).filter((r) => r.role_type === 'custom').length;

  const links = [
    { href: ROUTES.SYSTEM.BUSINESSES, label: 'Businesses', hint: 'Onboard businesses and their owners', icon: Building2 },
    { href: ROUTES.SYSTEM.USERS, label: 'Users', hint: 'Platform accounts and business owners', icon: Users },
    { href: ROUTES.SYSTEM.ROLES, label: 'Roles & RBAC', hint: 'Built-in roles and what they may do', icon: ShieldCheck },
    { href: ROUTES.SYSTEM.PERMISSIONS, label: 'System Registry', hint: 'Permission catalogue', icon: KeyRound },
    { href: ROUTES.SYSTEM.SUBSCRIPTIONS, label: 'Subscriptions', hint: 'Plans, payments and bank transfers', icon: CreditCard },
    { href: ROUTES.SYSTEM.SETTINGS, label: 'Settings', hint: 'Settings definitions and defaults', icon: Settings },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Platform Overview"
        description="You manage the system: businesses, access control, settings and subscriptions. Business operations are run by each business's own staff."
        breadcrumbs={[{ label: 'Platform' }]}
      />

      <div className="dashboard-grid">
        {loading ? (
          [1, 2, 3, 4].map((i) => <div key={i} className="glass-card h-40 rounded-[2rem] animate-pulse" />)
        ) : (
          <>
            <StatsCard title="Businesses" value={businesses.data?.length ?? 0} icon={Building2} iconColor="text-violet-400" />
            <StatsCard title="Users" value={users.data?.length ?? 0} icon={Users} iconColor="text-blue-400" />
            <StatsCard title="Business custom roles" value={customRoles} icon={ShieldCheck} iconColor="text-emerald-400" />
            <StatsCard title="Subscription plans" value={plans.data?.length ?? 0} icon={CreditCard} iconColor="text-amber-400" />
          </>
        )}
      </div>

      <BusinessesNeedingAttention />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {links.map(({ href, label, hint, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="glass-card group rounded-2xl p-5 border-border/40 flex items-start gap-4 hover:border-primary/40 transition-colors"
          >
            <div className="h-10 w-10 shrink-0 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-sm flex items-center gap-1.5">
                {label}
                <ArrowRight className="h-3.5 w-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
              </p>
              <p className="text-xs text-muted-foreground mt-1">{hint}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
