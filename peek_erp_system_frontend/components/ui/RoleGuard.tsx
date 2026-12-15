'use client';

import { useAuth } from '@/hooks/useAuth';
import { AccessDenied } from './AccessDenied';
import { ReactNode } from 'react';

interface RoleGuardProps {
  /** Allow through if user has ANY of these roles */
  roles?: string[];
  /** Allow through if user has ANY of these permissions */
  permissions?: string[];
  /** Override: completely forbid (useful for feature flags) */
  deny?: boolean;
  children: ReactNode;
  /** Optional fallback UI instead of AccessDenied page */
  fallback?: ReactNode;
}

/**
 * Page-level RBAC component.
 * Wraps page content and shows AccessDenied if the user doesn't meet requirements.
 *
 * Usage:
 *   <RoleGuard roles={['SUPER_ADMIN', 'ADMIN']}>
 *     <PageContent />
 *   </RoleGuard>
 */
export function RoleGuard({ roles = [], permissions = [], deny = false, children, fallback }: RoleGuardProps) {
  const { is, can, user } = useAuth();

  // No user loaded yet — don't flash denied state
  if (!user) return null;

  // Hard deny override
  if (deny) return fallback ? <>{fallback}</> : <AccessDenied />;

  // Role check (SUPER_ADMIN always passes all role-based guards)
  const passesRoleCheck =
    roles.length === 0 ||
    is('SUPER_ADMIN') ||
    is('SYSTEM') ||
    roles.some((r) => is(r));

  // Permission check
  const passesPermCheck =
    permissions.length === 0 ||
    is('SUPER_ADMIN') ||
    permissions.some((p) => can(p));

  if (!passesRoleCheck || !passesPermCheck) {
    return fallback ? <>{fallback}</> : <AccessDenied requiredRoles={roles} />;
  }

  return <>{children}</>;
}
