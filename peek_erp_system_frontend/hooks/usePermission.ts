'use client';

import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import {
  AccessContext,
  PermissionCheckOptions,
  PermissionGroup,
  canAccessRoute,
  getPermissionGroups,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
} from '@/utils/permissions';
import { normalizePermissionList } from '@/utils/permissionKey';
import { rbacService } from '@/services/rbac.service';

export function usePermission(contextOverrides?: Partial<AccessContext>) {
  const { user, isAuthenticated, isHydrated, updateUser } = useAuthStore();

  const mePermissionsQuery = useQuery({
    queryKey: ['auth', 'me-permissions'],
    queryFn: () => rbacService.getMyPermissions(),
    enabled: isAuthenticated,
    staleTime: 60 * 1000,
    retry: 2,
    refetchOnWindowFocus: true,
  });

  // Only write back when the permission set really changed — every caller of this hook
  // runs the effect, and an unconditional store write re-renders all subscribers.
  useEffect(() => {
    const next = mePermissionsQuery.data;
    if (!next) return;
    const current = useAuthStore.getState().user?.permissions;
    const same =
      Array.isArray(current) &&
      current.length === next.length &&
      current.every((p, i) => p === next[i]);
    if (!same) updateUser({ permissions: next });
  }, [mePermissionsQuery.data, updateUser]);

  const context = useMemo<AccessContext>(
    () => ({
      role: user?.roles?.[0],
      roles: user?.roles,
      businessId: contextOverrides?.businessId,
      branchId: contextOverrides?.branchId,
      strictTenant: contextOverrides?.strictTenant,
      bypassRoles: contextOverrides?.bypassRoles,
    }),
    [
      contextOverrides?.branchId,
      contextOverrides?.businessId,
      contextOverrides?.bypassRoles,
      contextOverrides?.strictTenant,
      user?.roles,
    ],
  );

  const normalizedPermissions = useMemo(
    () => normalizePermissionList(user?.permissions),
    [user?.permissions],
  );

  const has = (permission: string, options?: PermissionCheckOptions) =>
    hasPermission(normalizedPermissions, permission, context, options);

  const hasAny = (permissions: string[], options?: PermissionCheckOptions) =>
    hasAnyPermission(normalizedPermissions, permissions, context, options);

  const hasAll = (permissions: string[], options?: PermissionCheckOptions) =>
    hasAllPermissions(normalizedPermissions, permissions, context, options);

  const canRoute = (pathname: string) => canAccessRoute(pathname, normalizedPermissions, context);

  const permissionGroups: PermissionGroup[] = useMemo(
    () => getPermissionGroups(normalizedPermissions),
    [normalizedPermissions],
  );

  const hasPermissionArray = Array.isArray(user?.permissions);
  const isLoadingPermissions = !isHydrated || (isAuthenticated && (!user || !hasPermissionArray));

  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return;
    if (isLoadingPermissions) return;

    console.debug('[RBAC] Loaded permissions', {
      count: normalizedPermissions.length,
      sample: normalizedPermissions.slice(0, 20),
      roles: user?.roles || [],
    });
  }, [isLoadingPermissions, normalizedPermissions, user?.roles]);

  return {
    isLoadingPermissions,
    isAuthenticated,
    role: user?.roles?.[0],
    roles: user?.roles ?? [],
    permissions: normalizedPermissions,
    permissionGroups,
    hasPermission: has,
    hasAnyPermission: hasAny,
    hasAllPermissions: hasAll,
    canAccessRoute: canRoute,
  };
}
