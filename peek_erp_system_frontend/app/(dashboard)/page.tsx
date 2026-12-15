'use client';

import { useAuth } from '@/hooks/useAuth';
import { OwnerDashboard } from '@/components/dashboard/OwnerDashboard';
import { AdminDashboard } from '@/components/dashboard/AdminDashboard';
import { BranchManagerDashboard } from '@/components/dashboard/BranchManagerDashboard';
import { PlatformDashboard } from '@/components/dashboard/PlatformDashboard';
import { StaffHome } from '@/components/dashboard/StaffHome';
import { usePermission } from '@/hooks/usePermission';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/ui/PageHeader';

export default function DashboardPage() {
  const { user, isAuthenticated } = useAuth();
  const { hasAnyPermission } = usePermission();

  if (!isAuthenticated || !user) {
    return (
      <PageContainer>
        <PageHeader 
          title="Loading Dashboard..." 
          description="Preparing your personalized retail workspace and syncing real-time data."
        />
        <div className="dashboard-grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="glass-card rounded-[2rem] p-8 space-y-4 animate-pulse">
              <div className="h-2.5 w-24 bg-muted rounded-full" />
              <div className="h-10 w-32 bg-muted rounded-xl" />
              <div className="h-4 w-20 bg-muted rounded-lg" />
            </div>
          ))}
        </div>
      </PageContainer>
    );
  }

  // A plain function (not a component defined during render): an inline component gets
  // a new identity every render, so React remounted the dashboard on each store update —
  // which, combined with a store write on mount, looped forever (React error #185).
  const renderContent = () => {
    const roles = user.roles || [];

    // Platform roles run the system, not a business — no sales/stock analytics for them
    if (roles.includes('SYSTEM') || roles.includes('SUPER_ADMIN') || roles.includes('ADMIN')) {
      return <PlatformDashboard />;
    }

    if (roles.includes('OWNER')) {
      return <OwnerDashboard />;
    }

    if (roles.includes('BRANCH_MANAGER')) {
      return <BranchManagerDashboard />;
    }

    // Custom roles: analytics dashboard only when granted, otherwise shortcuts to their areas
    if (hasAnyPermission(['BACKEND:OVERVIEW:DASHBOARD:READ', 'BACKEND:OVERVIEW:DASHBOARD:LIST'])) {
      return <AdminDashboard />;
    }
    return <StaffHome />;
  };

  return (
    <PageContainer>
      {renderContent()}
    </PageContainer>
  );
}
