'use client';

import { ReactNode } from 'react';
import { usePermission } from '@/hooks/usePermission';

type VisibilityMode = 'hide' | 'disable';

interface RequirePermissionProps {
  permission?: string;
  anyPermissions?: string[];
  allPermissions?: string[];
  fallback?: ReactNode;
  children: ReactNode;
  mode?: VisibilityMode;
  disabledReason?: string;
}

export function RequirePermission({
  permission,
  anyPermissions,
  allPermissions,
  fallback = null,
  children,
  mode = 'hide',
  disabledReason = "You don't have permission to perform this action",
}: RequirePermissionProps) {
  const { hasPermission, hasAnyPermission, hasAllPermissions, isLoadingPermissions } = usePermission();

  if (isLoadingPermissions) {
    return null;
  }

  const allowedBySingle = permission ? hasPermission(permission) : true;
  const allowedByAny = anyPermissions?.length ? hasAnyPermission(anyPermissions) : true;
  const allowedByAll = allPermissions?.length ? hasAllPermissions(allPermissions) : true;
  const isAllowed = allowedBySingle && allowedByAny && allowedByAll;

  if (isAllowed) {
    return <>{children}</>;
  }

  if (mode === 'disable') {
    return (
      <span
        title={disabledReason}
        aria-disabled={true}
        className="inline-flex cursor-not-allowed opacity-50"
      >
        {children}
      </span>
    );
  }

  return <>{fallback}</>;
}
