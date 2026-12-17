'use client';

import { useState } from 'react';
import { AccessDenied } from '@/components/ui/AccessDenied';
import { PageHeader } from '@/components/ui/PageHeader';
import { BankTransfersTab } from '@/components/subscription/BankTransfersTab';
import { BusinessesTab } from '@/components/subscription/BusinessesTab';
import { OwnerSubscription } from '@/components/subscription/OwnerSubscription';
import { PlansTab } from '@/components/subscription/PlansTab';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/utils/cn';

const TABS = [
  { id: 'businesses', label: 'Businesses' },
  { id: 'transfers', label: 'Bank transfers' },
  { id: 'plans', label: 'Plans' },
] as const;

export default function SubscriptionsPage() {
  const { isSuperAdmin, isAdmin, isOwner } = useAuth();
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('businesses');

  if (isSuperAdmin || isAdmin) {
    return (
      <div className="pb-12">
        <PageHeader title="Subscriptions" description="Who may use the system, and until when." breadcrumbs={[{ label: 'Subscriptions' }]} />
        {/* Admins see the states; only the super admin decides about payments and plans */}
        {isSuperAdmin && (
          <div className="mb-6 flex gap-6 border-b border-border" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn('-mb-px border-b-2 pb-3 text-sm font-medium', tab === t.id ? 'border-primary' : 'border-transparent text-muted-foreground hover:text-foreground')}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
        {tab === 'businesses' && <BusinessesTab canEdit={isSuperAdmin} />}
        {tab === 'transfers' && <BankTransfersTab />}
        {tab === 'plans' && <PlansTab />}
      </div>
    );
  }
  if (!isOwner) return <AccessDenied requiredRoles={['OWNER']} />;
  return (
    <div className="pb-12">
      <PageHeader title="Subscription" description="Your plan, what it includes and your payments." breadcrumbs={[{ label: 'Subscription' }]} />
      <OwnerSubscription />
    </div>
  );
}
