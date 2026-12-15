'use client';

import { ReactNode, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { usePermission } from '@/hooks/usePermission';

interface RouteGuardProps {
  children: ReactNode;
  unauthorizedPath?: string;
}

export function RouteGuard({ children, unauthorizedPath = '/unauthorized' }: RouteGuardProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { canAccessRoute, isLoadingPermissions, isAuthenticated } = usePermission();

  const allowed = canAccessRoute(pathname);

  useEffect(() => {
    if (!isLoadingPermissions && isAuthenticated && !allowed) {
      router.replace(unauthorizedPath);
    }
  }, [allowed, isAuthenticated, isLoadingPermissions, router, unauthorizedPath]);

  if (isLoadingPermissions) {
    return <div className="min-h-[40vh] animate-pulse rounded-2xl bg-muted/40" />;
  }

  if (!allowed) {
    return null;
  }

  return <>{children}</>;
}
