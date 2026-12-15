'use client';

import React from 'react';
import { useAuth } from '@/hooks/useAuth';

interface PermissionGuardProps {
  permission?: string;
  role?: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

/**
 * 🛡️ Permission Guard Component
 * Conditionally renders children base on the user's roles and permissions.
 */
export function PermissionGuard({
  permission,
  role,
  children,
  fallback = null,
}: PermissionGuardProps) {
  const { can, is, isAuthenticated } = useAuth();

  if (!isAuthenticated) return <>{fallback}</>;

  // 👑 Role Check (Hierarchy aware)
  if (role && !is(role)) {
    return <>{fallback}</>;
  }

  // 🔑 Granular Permission Check
  if (permission && !can(permission)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
