'use client';

import { useAuth } from '@/hooks/useAuth';

interface PermissionGuardProps {
  children: React.ReactNode;
  permission?: string;
  role?: string;
  fallback?: React.ReactNode;
}

/**
 * 🛡️ Component-level access control guard
 * Usage: <PermissionGuard permission="finance:read" role="ADMIN">...</PermissionGuard>
 */
export function PermissionGuard({ children, permission, role, fallback = null }: PermissionGuardProps) {
  const { can, is } = useAuth();

  const hasPermission = !permission || can(permission);
  const hasRole = !role || is(role);

  if (!hasPermission || !hasRole) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
