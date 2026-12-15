import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import { Role, Permission, UserRole, PermissionGroup, RoleGroupsPayload } from '@/types/rbac.types';
import { ApiResponse } from '@/types/api.types';
import { normalizePermissionList, toPermissionKey } from '@/utils/permissionKey';

type UserAccessProfile = {
  roles: UserRole[];
  permissions: string[];
};

export const rbacService = {
  // ─── Roles ───
  async getRoles(params?: Record<string, any>): Promise<Role[]> {
    const response = await apiClient.get<ApiResponse<Role[]>>(API_ROUTES.RBAC.ROLES, { params });
    return response.data.data;
  },

  async getRoleByUuid(uuid: string): Promise<Role> {
    const response = await apiClient.get<ApiResponse<Role>>(API_ROUTES.RBAC.ROLE_BY_UUID(uuid));
    return response.data.data;
  },

  async createRole(data: Partial<Role>): Promise<Role> {
    const response = await apiClient.post<ApiResponse<Role>>(API_ROUTES.RBAC.ROLES, data);
    return response.data.data;
  },

  async updateRole(uuid: string, data: Partial<Role>): Promise<Role> {
    const response = await apiClient.patch<ApiResponse<Role>>(API_ROUTES.RBAC.ROLE_BY_UUID(uuid), data);
    return response.data.data;
  },

  async deleteRole(uuid: string): Promise<void> {
    await apiClient.delete(API_ROUTES.RBAC.ROLE_BY_UUID(uuid));
  },

  async reactivateRole(uuid: string): Promise<Role> {
    const response = await apiClient.patch<ApiResponse<Role>>(API_ROUTES.RBAC.REACTIVATE_ROLE(uuid));
    return response.data.data;
  },

  async getRolePermissions(roleUuid: string): Promise<Permission[]> {
    const response = await apiClient.get<ApiResponse<any>>(API_ROUTES.RBAC.ROLE_PERMISSIONS(roleUuid));
    const payload = response.data.data;

    if (Array.isArray(payload)) {
      return payload;
    }

    if (Array.isArray(payload?.permissions)) {
      return payload.permissions;
    }

    if (Array.isArray(payload?.role?.permissions)) {
      return payload.role.permissions;
    }

    return [];
  },

  async assignRolePermissions(roleUuid: string, permissionUuids: string[]): Promise<void> {
    await apiClient.post(API_ROUTES.RBAC.ASSIGN_ROLE_PERMISSION(roleUuid), { permission_ids: permissionUuids });
  },

  async updateRolePermissions(roleUuid: string, permissionUuids: string[]): Promise<void> {
    await rbacService.assignRolePermissions(roleUuid, permissionUuids);
  },

  async revokeRolePermissions(roleUuid: string, permissionUuids: string[]): Promise<void> {
    await apiClient.delete(API_ROUTES.RBAC.REVOKE_ROLE_PERMISSION(roleUuid), { data: { permission_ids: permissionUuids } });
  },

  // ─── Permissions ───
  async getPermissions(params?: Record<string, any>): Promise<Permission[]> {
    const response = await apiClient.get<ApiResponse<Permission[]>>(API_ROUTES.RBAC.PERMISSIONS, { params });
    return response.data.data;
  },

  async createPermission(data: Partial<Permission>): Promise<Permission> {
    const response = await apiClient.post<ApiResponse<Permission>>(API_ROUTES.RBAC.PERMISSIONS, data);
    return response.data.data;
  },

  async updatePermission(uuid: string, data: Partial<Permission>): Promise<Permission> {
    const response = await apiClient.patch<ApiResponse<Permission>>(
      API_ROUTES.RBAC.PERMISSION_BY_UUID(uuid),
      data,
    );
    return response.data.data;
  },

  async deletePermission(uuid: string): Promise<void> {
    await apiClient.delete(API_ROUTES.RBAC.PERMISSION_BY_UUID(uuid));
  },

  async reactivatePermission(uuid: string): Promise<Permission> {
    const response = await apiClient.patch<ApiResponse<Permission>>(
      API_ROUTES.RBAC.REACTIVATE_PERMISSION(uuid),
    );
    return response.data.data;
  },

  // ─── Permission Groups ───
  async getPermissionGroups(params?: Record<string, any>): Promise<PermissionGroup[]> {
    const response = await apiClient.get<ApiResponse<PermissionGroup[]>>(API_ROUTES.RBAC.PERMISSION_GROUPS, {
      params,
    });
    return response.data.data;
  },

  async getPermissionGroupByUuid(uuid: string): Promise<PermissionGroup> {
    const response = await apiClient.get<ApiResponse<PermissionGroup>>(
      API_ROUTES.RBAC.PERMISSION_GROUP_BY_UUID(uuid),
    );
    return response.data.data;
  },

  async createPermissionGroup(data: {
    name: string;
    description?: string;
  }): Promise<PermissionGroup> {
    const response = await apiClient.post<ApiResponse<PermissionGroup>>(
      API_ROUTES.RBAC.PERMISSION_GROUPS,
      data,
    );
    return response.data.data;
  },

  async updatePermissionGroup(
    uuid: string,
    data: { name?: string; description?: string },
  ): Promise<PermissionGroup> {
    const response = await apiClient.patch<ApiResponse<PermissionGroup>>(
      API_ROUTES.RBAC.PERMISSION_GROUP_BY_UUID(uuid),
      data,
    );
    return response.data.data;
  },

  async deletePermissionGroup(uuid: string): Promise<void> {
    await apiClient.delete(API_ROUTES.RBAC.PERMISSION_GROUP_BY_UUID(uuid));
  },

  async addPermissionToGroup(groupUuid: string, permissionUuid: string): Promise<void> {
    await apiClient.post(API_ROUTES.RBAC.GROUP_PERMISSIONS(groupUuid), {
      permission_uuid: permissionUuid,
    });
  },

  async removePermissionFromGroup(groupUuid: string, permissionUuid: string): Promise<void> {
    await apiClient.delete(API_ROUTES.RBAC.GROUP_PERMISSION_BY_UUID(groupUuid, permissionUuid));
  },

  // ─── Role ↔ Group ───
  async getRoleGroups(roleUuid: string): Promise<RoleGroupsPayload> {
    const response = await apiClient.get<ApiResponse<RoleGroupsPayload>>(API_ROUTES.RBAC.ROLE_GROUPS(roleUuid));
    return response.data.data;
  },

  async assignGroupToRole(roleUuid: string, groupUuid: string): Promise<void> {
    await apiClient.post(API_ROUTES.RBAC.ROLE_GROUPS(roleUuid), { group_uuid: groupUuid });
  },

  async removeGroupFromRole(roleUuid: string, groupUuid: string): Promise<void> {
    await apiClient.delete(API_ROUTES.RBAC.ROLE_GROUP_BY_UUID(roleUuid, groupUuid));
  },

  // ─── User Roles ───
  async getUserRoles(params?: Record<string, any>): Promise<UserRole[]> {
    const response = await apiClient.get<ApiResponse<UserRole[]>>(API_ROUTES.RBAC.USER_ROLES, { params });
    return response.data.data;
  },

  async getUserAccessProfile(userUuid: string): Promise<UserAccessProfile> {
    const response = await apiClient.get<ApiResponse<UserRole[]>>(API_ROUTES.RBAC.USER_ROLES_BY_USER(userUuid));
    const roles = response.data.data || [];

    const permissionSet = new Set<string>();
    roles.forEach((assignment: any) => {
      (assignment?.role?.permissions || []).forEach((permission: any) => {
        const code = toPermissionKey(permission);
        if (code) permissionSet.add(code);
      });
      (assignment?.role?.permissionGroups || []).forEach((group: any) => {
        (group?.permissions || []).forEach((permission: any) => {
          const code = toPermissionKey(permission);
          if (code) permissionSet.add(code);
        });
      });
    });

    return {
      roles,
      permissions: normalizePermissionList(Array.from(permissionSet)),
    };
  },

  async assignRoleToUser(data: {
    target_user_uuid: string;
    role_uuid: string;
    branch_uuid?: string;
    expires_at?: string | null;
  }): Promise<UserRole> {
    const response = await apiClient.post<ApiResponse<UserRole>>(API_ROUTES.RBAC.USER_ROLES, data);
    return response.data.data;
  },

  // branchUuid identifies which assignment to revoke when the role is held per branch
  async revokeUserRole(targetUserUuid: string, roleUuid: string, branchUuid?: string | null): Promise<void> {
    await apiClient.delete(API_ROUTES.RBAC.USER_ROLES, {
      data: { target_user_uuid: targetUserUuid, role_uuid: roleUuid, branch_uuid: branchUuid || null },
    });
  },

  async getUserRoleAssignments(userUuid: string): Promise<any[]> {
    const response = await apiClient.get<ApiResponse<any[]>>(
      API_ROUTES.RBAC.USER_ROLES_BY_USER(userUuid),
    );
    return response.data.data || [];
  },

  async getMyPermissions(): Promise<string[]> {
    const response = await apiClient.get<ApiResponse<{ permissions: string[] }>>(
      API_ROUTES.AUTH.ME_PERMISSIONS,
    );
    return normalizePermissionList(response.data.data?.permissions || []);
  },
};
