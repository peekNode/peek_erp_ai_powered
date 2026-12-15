export interface Role {
  id: string;
  uuid: string;
  businessId?: string; // null for system roles
  name: string;
  slug?: string; // frontend legacy, role_code preferred
  role_code?: string; // ⚡ Backend field
  description?: string;
  type?: 'SYSTEM' | 'CUSTOM'; // frontend legacy
  role_type: 'system' | 'super_admin' | 'admin' | 'owner' | 'branch_manager' | 'custom'; // ⚡ Backend field
  priority?: number;
  level?: number; // hierarchy level (legacy)
  permissions?: Permission[];
  isActive?: boolean; // legacy
  is_active: boolean; // ⚡ Backend field
  createdAt?: string; // legacy
  created_at: string; // ⚡ Backend field
  updatedAt?: string; // legacy
  updated_at?: string; // ⚡ Backend field
}

export interface Permission {
  id?: string;
  uuid: string;
  name: string;
  slug?: string; // legacy
  permission_code: string; // ⚡ Backend field
  layer?: string;
  module: string;
  action: string; 
  resource: string;
  description?: string;
  is_active: boolean; // ⚡ Backend field
  created_at: string; // ⚡ Backend field
  updated_at?: string; // ⚡ Backend field
}

export interface PermissionGroup {
  uuid: string;
  name: string;
  description?: string;
  permissions?: Permission[];
  created_at?: string;
  updated_at?: string;
}

export interface RoleGroupsPayload {
  role: Pick<Role, 'uuid' | 'name' | 'role_code' | 'role_type'>;
  groups: PermissionGroup[];
}

export interface UserRole {
  id: string;
  uuid: string;
  userId: string;
  roleId: string;
  businessId?: string;
  branchId?: string;
  role?: Role;
  assignedAt: string;
}

export type SystemRole = 'SYSTEM' | 'SUPER_ADMIN' | 'ADMIN' | 'OWNER' | 'BRANCH_MANAGER';

export const ROLE_HIERARCHY: Record<SystemRole, number> = {
  SYSTEM: 0,
  SUPER_ADMIN: 1,
  ADMIN: 2,
  OWNER: 2,
  BRANCH_MANAGER: 3,
};

export const ERP_MODULES = [
  'dashboard',
  'inventory',
  'products',
  'sales',
  'purchases',
  'finance',
  'analytics',
  'customers',
  'suppliers',
  'users',
  'roles',
  'businesses',
  'branches',
  'settings',
  'notifications',
  'subscriptions',
] as const;

export type ErpModule = typeof ERP_MODULES[number];
export type PermissionAction = 'create' | 'read' | 'update' | 'delete' | 'manage';
