import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { rbacService } from '@/services/rbac.service';
import { Role, Permission, UserRole, PermissionGroup, RoleGroupsPayload } from '@/types/rbac.types';
import { toast } from 'sonner';

/**
 * 🛡️ useRoles
 * Fetches all roles available in the system.
 */
export const useRoles = (params?: Record<string, any>) => {
  return useQuery<Role[]>({
    queryKey: ['rbac', 'roles', params],
    queryFn: () => rbacService.getRoles(params),
  });
};

/**
 * 🛡️ usePermissions
 * Fetches all granular permissions from the registry.
 */
export const usePermissions = (params?: Record<string, any>) => {
  return useQuery<Permission[]>({
    queryKey: ['rbac', 'permissions', params],
    queryFn: () => rbacService.getPermissions(params),
  });
};

export const usePermissionGroups = (params?: Record<string, any>) => {
  return useQuery<PermissionGroup[]>({
    queryKey: ['rbac', 'permission-groups', params],
    queryFn: () => rbacService.getPermissionGroups(params),
  });
};

export const useRoleGroups = (roleUuid?: string) => {
  return useQuery<RoleGroupsPayload>({
    queryKey: ['rbac', 'role-groups', roleUuid],
    queryFn: () => rbacService.getRoleGroups(roleUuid!),
    enabled: Boolean(roleUuid),
  });
};

/**
 * 🛡️ useUserRoles
 * Fetches specific user-to-role assignments.
 */
export const useUserRoles = (params?: Record<string, any>) => {
  return useQuery<UserRole[]>({
    queryKey: ['rbac', 'user-roles', params],
    queryFn: () => rbacService.getUserRoles(params),
  });
};

/**
 * 🛡️ useRBACMutations
 * Centralized governance actions for creating, updating, and deleting roles.
 */
export const useRBACMutations = () => {
  const queryClient = useQueryClient();

  const createRole = useMutation({
    mutationFn: (data: Partial<Role>) => rbacService.createRole(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rbac', 'roles'] });
      toast.success('Role created successfully');
    },
    onError: (error: any) => toast.error(error.response?.data?.message || 'Failed to create role'),
  });

  const updateRole = useMutation({
    mutationFn: ({ uuid, data }: { uuid: string; data: Partial<Role> }) => 
      rbacService.updateRole(uuid, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rbac', 'roles'] });
      toast.success('Role updated successfully');
    },
    onError: (error: any) => toast.error(error.response?.data?.message || 'Failed to update role'),
  });

  const deleteRole = useMutation({
    mutationFn: (uuid: string) => rbacService.deleteRole(uuid),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rbac', 'roles'] });
      toast.success('Role deleted permanently');
    },
    onError: (error: any) => toast.error(error.response?.data?.message || 'Failed to delete role'),
  });

  const createPermissionGroup = useMutation({
    mutationFn: (data: { name: string; description?: string }) => rbacService.createPermissionGroup(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rbac', 'permission-groups'] });
      toast.success('Permission group created successfully');
    },
    onError: (error: any) =>
      toast.error(error.response?.data?.message || 'Failed to create permission group'),
  });

  const updatePermissionGroup = useMutation({
    mutationFn: ({ uuid, data }: { uuid: string; data: { name?: string; description?: string } }) =>
      rbacService.updatePermissionGroup(uuid, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rbac', 'permission-groups'] });
      toast.success('Permission group updated successfully');
    },
    onError: (error: any) =>
      toast.error(error.response?.data?.message || 'Failed to update permission group'),
  });

  const deletePermissionGroup = useMutation({
    mutationFn: (uuid: string) => rbacService.deletePermissionGroup(uuid),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rbac', 'permission-groups'] });
      toast.success('Permission group deleted');
    },
    onError: (error: any) =>
      toast.error(error.response?.data?.message || 'Failed to delete permission group'),
  });

  return {
    createRole,
    updateRole,
    deleteRole,
    createPermissionGroup,
    updatePermissionGroup,
    deletePermissionGroup,
  };
};
