'use client';

import Link from 'next/link';
import { ShoppingCart, Package, Users, Layers, ArrowRight } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { usePermission } from '@/hooks/usePermission';
import { useAuth } from '@/hooks/useAuth';
import { useBusinessStore } from '@/store/business.store';
import { ROUTES } from '@/constants/routes';

/**
 * Home for staff on custom roles (e.g. Cashier) who don't hold dashboard analytics:
 * shortcuts to exactly the areas their permissions open.
 */
export function StaffHome() {
  const { user } = useAuth();
  const { canAccessRoute } = usePermission();
  const { activeBusiness, activeBranch } = useBusinessStore();

  const shortcuts = [
    { href: ROUTES.BUSINESS.SALES, label: 'Make Sale', hint: 'Open the POS', icon: ShoppingCart },
    { href: ROUTES.BUSINESS.INVENTORY, label: 'Inventory', hint: 'Check stock levels', icon: Package },
    { href: ROUTES.BUSINESS.CUSTOMERS, label: 'Customers', hint: 'Find or add customers', icon: Users },
    { href: ROUTES.BUSINESS.INSTALLMENTS, label: 'Hire Purchase', hint: 'Installment contracts', icon: Layers },
  ].filter((s) => canAccessRoute(s.href));

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Welcome${user?.firstName ? `, ${user.firstName}` : ''}`}
        description={[activeBusiness?.name, activeBranch?.name].filter(Boolean).join(' · ') || 'Your workspace'}
        breadcrumbs={[{ label: 'Home' }]}
      />
      {shortcuts.length ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {shortcuts.map(({ href, label, hint, icon: Icon }) => (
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
      ) : (
        <p className="text-sm text-muted-foreground">
          Your role doesn&apos;t include any areas yet. Ask your manager to grant you permissions.
        </p>
      )}
    </div>
  );
}
