'use client';

import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  Plus,
  Check,
  X,
  Lock,
  Loader2,
  AlertTriangle,
  Link2,
  Layers,
  Pencil,
  Trash2,
  ToggleLeft,
  ToggleRight,
  Search,
  ChevronDown,
  ChevronUp,
  Shield,
} from 'lucide-react';
import { usePermission } from '@/hooks/usePermission';
import {
  usePermissionGroups,
  usePermissions,
  useRoleGroups,
  useRoles,
  useRBACMutations,
} from '@/hooks/useRBAC';
import { rbacService } from '@/services/rbac.service';
import { Role, Permission, PermissionGroup } from '@/types/rbac.types';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal } from '@/components/ui/Modal';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';

// ─── Helpers ───────────────────────────────────────────────────────────────
const getErrorMessage = (error: unknown, fallback: string) => {
  if (typeof error === 'object' && error && 'response' in error) {
    const response = (error as { response?: { data?: { message?: string } } }).response;
    if (response?.data?.message) return response.data.message;
  }
  return fallback;
};

const getErrorPayload = (error: unknown) => {
  if (typeof error !== 'object' || !error || !('response' in error)) {
    return { errorCode: undefined as string | undefined, data: undefined as { uuid?: string } | undefined };
  }

  const response = (error as {
    response?: {
      data?: {
        errorCode?: string;
        data?: { uuid?: string };
      };
    };
  }).response;

  return {
    errorCode: response?.data?.errorCode,
    data: response?.data?.data,
  };
};

const ROLE_TYPE_LABELS: Record<string, string> = {
  system: 'System',
  super_admin: 'Super Admin',
  admin: 'Admin',
  owner: 'Owner',
  branch_manager: 'Branch Manager',
  custom: 'Custom',
};

const ROLE_TYPE_COLORS: Record<string, string> = {
  system: 'bg-red-500/10 text-red-600 border-red-500/20',
  super_admin: 'bg-purple-500/10 text-purple-600 border-purple-500/20',
  admin: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  owner: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  branch_manager: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  custom: 'bg-muted text-muted-foreground border-border',
};

// ─── RoleFormModal Component ───────────────────────────────────────────────
interface RoleFormModalProps {
  open: boolean;
  onClose: () => void;
  editingRole?: Role | null;
  onSuccess: (role: Role) => void;
}

function RoleFormModal({ open, onClose, editingRole, onSuccess }: RoleFormModalProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(editingRole?.name ?? '');
  const [description, setDescription] = useState(editingRole?.description ?? '');
  const [reactivateRoleUuid, setReactivateRoleUuid] = useState<string | null>(null);
  const isEditing = Boolean(editingRole);

  React.useEffect(() => {
    if (open) {
      setName(editingRole?.name ?? '');
      setDescription(editingRole?.description ?? '');
    }
  }, [open, editingRole]);

  const createMutation = useMutation({
    mutationFn: (payload: { name: string; description?: string }) =>
      rbacService.createRole({ name: payload.name, description: payload.description, role_type: 'custom' } as Partial<Role>),
    onSuccess: async (role) => {
      toast.success('Role created successfully');
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'roles'] });
      onSuccess(role);
      onClose();
    },
    onError: (e: unknown) => {
      const { errorCode, data } = getErrorPayload(e);
      if (errorCode === 'ROLE_DELETED_EXISTS' && data?.uuid) {
        setReactivateRoleUuid(data.uuid);
        return;
      }
      toast.error(getErrorMessage(e, 'Failed to create role'));
    },
  });

  const updateMutation = useMutation({
    mutationFn: (payload: { name: string; description?: string }) =>
      rbacService.updateRole(editingRole!.uuid, { name: payload.name, description: payload.description }),
    onSuccess: async (role) => {
      toast.success('Role updated successfully');
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'roles'] });
      onSuccess(role);
      onClose();
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to update role')),
  });

  const reactivateMutation = useMutation({
    mutationFn: (uuid: string) => rbacService.reactivateRole(uuid),
    onSuccess: async (role) => {
      toast.success('Role reactivated successfully');
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'roles'] });
      onSuccess(role);
      setReactivateRoleUuid(null);
      onClose();
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to reactivate role')),
  });

  const isPending = createMutation.isPending || updateMutation.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { toast.error('Role name is required'); return; }
    const payload = { name: name.trim(), description: description.trim() || undefined };
    if (isEditing) {
      updateMutation.mutate(payload);
    } else {
      createMutation.mutate(payload);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={isEditing ? `Edit Role: ${editingRole?.name}` : 'Create New Role'}
        description={isEditing ? 'Update role name and description.' : 'Define a new custom role for your organization.'}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Role Name <span className="text-destructive">*</span>
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Sales Auditor, Inventory Clerk"
            className="w-full rounded-xl border border-border/50 bg-background/60 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
            autoFocus
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Description
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the scope and responsibilities of this role..."
            rows={3}
            className="w-full rounded-xl border border-border/50 bg-background/60 px-3 py-2.5 text-sm resize-none focus:ring-2 focus:ring-primary/20 outline-none transition-all"
          />
        </div>

        <div className="flex justify-end gap-3 pt-2 border-t border-border/40">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold rounded-xl border border-border/40 hover:bg-muted transition-all"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center gap-2 px-6 py-2 text-sm font-bold rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50"
          >
            {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {isEditing ? 'Save Changes' : 'Create Role'}
          </button>
        </div>
        </form>
      </Modal>

      <ConfirmActionModal
        open={Boolean(reactivateRoleUuid)}
        onClose={() => setReactivateRoleUuid(null)}
        onConfirm={() => {
          if (!reactivateRoleUuid) return;
          reactivateMutation.mutate(reactivateRoleUuid);
        }}
        pending={reactivateMutation.isPending}
        title="Reactivate existing role?"
        description="This item already exists but is inactive. Do you want to reactivate it?"
        confirmLabel="Reactivate"
        variant="reactivate"
      />
    </>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────
export default function RoleManagementPage() {
  const { hasPermission, roles: myRoles, permissions: myPermissions } = usePermission();
  const queryClient = useQueryClient();
  // Platform accounts define built-in roles; business users (owner, branch manager)
  // only shape their own custom roles, and only with permissions they hold themselves.
  const isPlatformUser = myRoles.some((r) => ['SYSTEM', 'SUPER_ADMIN', 'ADMIN'].includes(r));
  const myPermissionSet = useMemo(() => new Set(myPermissions), [myPermissions]);
  const { createPermissionGroup, updatePermissionGroup, deletePermissionGroup } = useRBACMutations();

  // ── Permission Gates ──
  const canListRoles = hasPermission('BACKEND:ADMINISTRATION:ROLE:LIST');
  const canCreateRole = hasPermission('BACKEND:ADMINISTRATION:ROLE:CREATE');
  const canUpdateRole = hasPermission('BACKEND:ADMINISTRATION:ROLE:UPDATE');
  const canDeleteRole = hasPermission('BACKEND:ADMINISTRATION:ROLE:DELETE');
  const canAssignPermission = hasPermission('BACKEND:ADMINISTRATION:ROLE_PERMISSION:ASSIGN');
  const canRevokePermission = hasPermission('BACKEND:ADMINISTRATION:ROLE_PERMISSION:REVOKE');
  const canListPermissions = hasPermission('BACKEND:ADMINISTRATION:PERMISSION:LIST');

  // ── View State ──
  const [activeRoleUuid, setActiveRoleUuid] = useState<string | null>(null);
  const [view, setView] = useState<'list' | 'detail'>('list');
  const [activeTab, setActiveTab] = useState<'role-permissions' | 'permission-groups' | 'role-groups'>('role-permissions');
  const [roleSearch, setRoleSearch] = useState('');
  const [permSearch, setPermSearch] = useState('');
  const [groupSearch, setGroupSearch] = useState('');
  const [activeGroupUuid, setActiveGroupUuid] = useState<string | null>(null);
  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set());

  // ── Form/Modal State ──
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDescription, setNewGroupDescription] = useState('');
  const [editingGroupUuid, setEditingGroupUuid] = useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = useState('');
  const [editingGroupDescription, setEditingGroupDescription] = useState('');
  const [rolePendingDelete, setRolePendingDelete] = useState<Role | null>(null);
  const [groupPendingDelete, setGroupPendingDelete] = useState<PermissionGroup | null>(null);

  // ── Data Queries ──
  const { data: roles = [], isLoading: rolesLoading } = useRoles();
  const { data: permissions = [], isLoading: permissionsLoading } = usePermissions();
  const { data: permissionGroups = [], isLoading: groupsLoading } = usePermissionGroups();

  const activeRole = useMemo(
    () => roles.find((r) => r.uuid === activeRoleUuid) || null,
    [roles, activeRoleUuid],
  );

  const isProtectedRole =
    activeRole?.role_type === 'system' || (!isPlatformUser && activeRole?.role_type !== 'custom');

  React.useEffect(() => {
    if (!activeRoleUuid && roles.length > 0) {
      const firstEditable = roles.find((role) => role.role_type !== 'system');
      setActiveRoleUuid((firstEditable || roles[0]).uuid);
    }
  }, [roles, activeRoleUuid]);

  const { data: rolePermissions = [], isLoading: rolePermissionsLoading } = useQuery<Permission[]>({
    queryKey: ['rbac', 'role-permissions', activeRole?.uuid],
    queryFn: () => rbacService.getRolePermissions(activeRole!.uuid),
    enabled: Boolean(activeRole?.uuid),
  });

  const activeGroup = useMemo(
    () => permissionGroups.find((g) => g.uuid === activeGroupUuid) || permissionGroups[0] || null,
    [permissionGroups, activeGroupUuid],
  );

  React.useEffect(() => {
    if (!activeGroupUuid && permissionGroups.length > 0) {
      setActiveGroupUuid(permissionGroups[0].uuid);
    }
  }, [permissionGroups, activeGroupUuid]);

  const { data: groupDetails } = useQuery<PermissionGroup>({
    queryKey: ['rbac', 'permission-group', activeGroup?.uuid],
    queryFn: () => rbacService.getPermissionGroupByUuid(activeGroup!.uuid),
    enabled: Boolean(activeGroup?.uuid),
  });

  const { data: roleGroupsPayload, isLoading: roleGroupsLoading } = useRoleGroups(activeRole?.uuid);
  const assignedGroupSet = useMemo(
    () => new Set((roleGroupsPayload?.groups || []).map((g) => g.uuid)),
    [roleGroupsPayload?.groups],
  );
  const assignedGroupPermissionsSet = useMemo(() => {
    const set = new Set<string>();
    (roleGroupsPayload?.groups || []).forEach((group) => {
      (group.permissions || []).forEach((p) => { if (p.uuid) set.add(p.uuid); });
    });
    return set;
  }, [roleGroupsPayload?.groups]);
  const groupPermissionSet = useMemo(
    () => new Set((groupDetails?.permissions || []).map((p) => p.uuid)),
    [groupDetails?.permissions],
  );
  const assignedPermissionSet = useMemo(() => {
    const set = new Set(rolePermissions.map((p) => p.uuid));
    assignedGroupPermissionsSet.forEach((uuid) => set.add(uuid));
    return set;
  }, [rolePermissions, assignedGroupPermissionsSet]);

  // ── Mutations ──
  const deleteMutation = useMutation({
    mutationFn: (uuid: string) => rbacService.deleteRole(uuid),
    onSuccess: async () => {
      toast.success('Role deleted');
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'roles'] });
      if (activeRoleUuid && roles.length > 1) {
        const remaining = roles.filter((r) => r.uuid !== activeRoleUuid);
        setActiveRoleUuid(remaining[0]?.uuid ?? null);
      }
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to delete role')),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ uuid, is_active }: { uuid: string; is_active: boolean }) =>
      rbacService.updateRole(uuid, { is_active }),
    onSuccess: async (_, vars) => {
      toast.success(vars.is_active ? 'Role activated' : 'Role deactivated');
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'roles'] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to update role status')),
  });

  const assignPermissionMutation = useMutation({
    mutationFn: ({ roleUuid, permissionUuid }: { roleUuid: string; permissionUuid: string }) =>
      rbacService.assignRolePermissions(roleUuid, [permissionUuid]),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'role-permissions', activeRole?.uuid] });
      toast.success('Permission assigned');
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to assign permission')),
  });

  const revokePermissionMutation = useMutation({
    mutationFn: ({ roleUuid, permissionUuid }: { roleUuid: string; permissionUuid: string }) =>
      rbacService.revokeRolePermissions(roleUuid, [permissionUuid]),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'role-permissions', activeRole?.uuid] });
      toast.success('Permission revoked');
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to revoke permission')),
  });

  const addGroupPermissionMutation = useMutation({
    mutationFn: ({ groupUuid, permissionUuid }: { groupUuid: string; permissionUuid: string }) =>
      rbacService.addPermissionToGroup(groupUuid, permissionUuid),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'permission-group', activeGroup?.uuid] });
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'permission-groups'] });
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'role-groups', activeRole?.uuid] });
      toast.success('Permission added to group');
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to add permission to group')),
  });

  const removeGroupPermissionMutation = useMutation({
    mutationFn: ({ groupUuid, permissionUuid }: { groupUuid: string; permissionUuid: string }) =>
      rbacService.removePermissionFromGroup(groupUuid, permissionUuid),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'permission-group', activeGroup?.uuid] });
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'permission-groups'] });
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'role-groups', activeRole?.uuid] });
      toast.success('Permission removed from group');
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to remove permission from group')),
  });

  const assignGroupToRoleMutation = useMutation({
    mutationFn: ({ roleUuid, groupUuid }: { roleUuid: string; groupUuid: string }) =>
      rbacService.assignGroupToRole(roleUuid, groupUuid),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'role-groups', activeRole?.uuid] });
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'role-permissions', activeRole?.uuid] });
      toast.success('Group assigned to role');
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to assign group to role')),
  });

  const removeGroupFromRoleMutation = useMutation({
    mutationFn: ({ roleUuid, groupUuid }: { roleUuid: string; groupUuid: string }) =>
      rbacService.removeGroupFromRole(roleUuid, groupUuid),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'role-groups', activeRole?.uuid] });
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'role-permissions', activeRole?.uuid] });
      toast.success('Group removed from role');
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to remove group from role')),
  });

  // ── Computed ──
  const filteredRoles = useMemo(() => {
    const q = roleSearch.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter((r) =>
      r.name.toLowerCase().includes(q) ||
      (r.description || '').toLowerCase().includes(q) ||
      r.role_type.toLowerCase().includes(q),
    );
  }, [roles, roleSearch]);

  const filteredPermissions = useMemo(() => {
    const q = permSearch.trim().toLowerCase();
    const grantable = isPlatformUser
      ? permissions
      : permissions.filter((p) => myPermissionSet.has((p.permission_code || '').toLowerCase()));
    if (!q) return grantable;
    return grantable.filter((p) =>
      (p.permission_code?.toLowerCase() || '').includes(q) ||
      (p.module?.toLowerCase() || '').includes(q) ||
      (p.action?.toLowerCase() || '').includes(q) ||
      (p.resource?.toLowerCase() || '').includes(q),
    );
  }, [permissions, permSearch, isPlatformUser, myPermissionSet]);

  const groupedPermissions = useMemo(() => {
    const grouped: Record<string, Record<string, Permission[]>> = {};
    filteredPermissions.forEach((p) => {
      const mod = (p.module || 'UNKNOWN').toUpperCase();
      const res = (p.resource || 'GENERAL').toUpperCase();
      if (!grouped[mod]) grouped[mod] = {};
      if (!grouped[mod][res]) grouped[mod][res] = [];
      grouped[mod][res].push(p);
    });
    return Object.entries(grouped)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([moduleName, resources]) => ({
        moduleName,
        resources: Object.entries(resources)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([resource, perms]) => ({
            resource,
            perms: perms.sort((a, b) => (a.permission_code || '').localeCompare(b.permission_code || '')),
          })),
      }));
  }, [filteredPermissions]);

  const filteredGroups = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    if (!q) return permissionGroups;
    return permissionGroups.filter(
      (g) => g.name.toLowerCase().includes(q) || (g.description || '').toLowerCase().includes(q),
    );
  }, [permissionGroups, groupSearch]);

  // ── Handlers ──
  const onDeleteRole = async (role: Role) => {
    setRolePendingDelete(role);
  };

  const confirmDeleteRole = async () => {
    if (!rolePendingDelete) return;
    await deleteMutation.mutateAsync(rolePendingDelete.uuid);
    setRolePendingDelete(null);
  };

  const confirmDeleteGroup = async () => {
    if (!groupPendingDelete) return;
    await deletePermissionGroup.mutateAsync(groupPendingDelete.uuid);
    setGroupPendingDelete(null);
  };

  const onToggleActive = (role: Role) => {
    toggleActiveMutation.mutate({ uuid: role.uuid, is_active: !role.is_active });
  };

  const onOpenEditModal = (role: Role) => {
    setEditingRole(role);
    setIsRoleModalOpen(true);
  };

  const onOpenCreateModal = () => {
    setEditingRole(null);
    setIsRoleModalOpen(true);
  };

  const onOpenDetail = (role: Role) => {
    setActiveRoleUuid(role.uuid);
    setView('detail');
  };

  const onTogglePermission = async (permission: Permission) => {
    if (!activeRole?.uuid) { toast.error('Select a role first'); return; }
    if (isProtectedRole) { toast.error('System roles are protected'); return; }
    const assigned = assignedPermissionSet.has(permission.uuid);
    const inherited = !rolePermissions.some((p) => p.uuid === permission.uuid) && assigned;
    if (inherited) { toast.error('This permission is inherited from a group — remove the group instead'); return; }
    if (assigned) {
      await revokePermissionMutation.mutateAsync({ roleUuid: activeRole.uuid, permissionUuid: permission.uuid });
    } else {
      await assignPermissionMutation.mutateAsync({ roleUuid: activeRole.uuid, permissionUuid: permission.uuid });
    }
  };

  const onToggleGroupPermission = async (permission: Permission) => {
    if (!activeGroup?.uuid) { toast.error('Select a permission group first'); return; }
    const assigned = groupPermissionSet.has(permission.uuid);
    if (assigned) {
      await removeGroupPermissionMutation.mutateAsync({ groupUuid: activeGroup.uuid, permissionUuid: permission.uuid });
    } else {
      await addGroupPermissionMutation.mutateAsync({ groupUuid: activeGroup.uuid, permissionUuid: permission.uuid });
    }
  };

  const onToggleRoleGroup = async (group: PermissionGroup) => {
    if (!activeRole?.uuid) { toast.error('Select a role first'); return; }
    if (isProtectedRole) { toast.error('System role is protected'); return; }
    const assigned = assignedGroupSet.has(group.uuid);
    if (assigned) {
      await removeGroupFromRoleMutation.mutateAsync({ roleUuid: activeRole.uuid, groupUuid: group.uuid });
    } else {
      await assignGroupToRoleMutation.mutateAsync({ roleUuid: activeRole.uuid, groupUuid: group.uuid });
    }
  };

  const onCreateGroup = async () => {
    if (!newGroupName.trim()) { toast.error('Group name is required'); return; }
    await createPermissionGroup.mutateAsync({ name: newGroupName.trim(), description: newGroupDescription.trim() || undefined });
    setIsCreateGroupOpen(false);
    setNewGroupName('');
    setNewGroupDescription('');
  };

  const saveEditGroup = async () => {
    if (!editingGroupUuid) return;
    await updatePermissionGroup.mutateAsync({
      uuid: editingGroupUuid,
      data: { name: editingGroupName.trim(), description: editingGroupDescription.trim() || undefined },
    });
    setEditingGroupUuid(null);
    setEditingGroupName('');
    setEditingGroupDescription('');
  };

  const toggleModule = (moduleName: string) => {
    setExpandedModules((prev) => {
      const next = new Set(prev);
      if (next.has(moduleName)) next.delete(moduleName); else next.add(moduleName);
      return next;
    });
  };

  // ── Access Gate ──
  if (!canListRoles) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center">
          <AlertTriangle className="w-8 h-8 text-destructive" />
        </div>
        <h2 className="text-xl font-bold">Unauthorized Access</h2>
        <p className="text-muted-foreground max-w-sm text-sm">
          You need the <code className="bg-muted px-1 rounded text-xs">BACKEND:ADMINISTRATION:ROLE:LIST</code> permission to access this page.
        </p>
      </div>
    );
  }

  // ── Detail View ──
  if (view === 'detail' && activeRole) {
    return (
      <div className="space-y-6 animate-in fade-in duration-500">
        {/* Back header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setView('list')}
              className="p-2 rounded-xl border border-border/40 hover:bg-muted transition-all text-muted-foreground hover:text-foreground"
            >
              ← Back
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight">{activeRole.name}</h1>
                <span className={cn('px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border', ROLE_TYPE_COLORS[activeRole.role_type])}>
                  {ROLE_TYPE_LABELS[activeRole.role_type] || activeRole.role_type}
                </span>
                <span className={cn('px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border', activeRole.is_active ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' : 'bg-muted text-muted-foreground border-border')}>
                  {activeRole.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
              <p className="text-sm text-muted-foreground">{activeRole.description || 'No description'}</p>
            </div>
          </div>

          {!isProtectedRole && (
            <div className="flex items-center gap-2">
              {canUpdateRole && (
                <button
                  onClick={() => onOpenEditModal(activeRole)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border/40 text-sm font-semibold hover:bg-muted transition-all"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </button>
              )}
              {canUpdateRole && (
                <button
                  onClick={() => onToggleActive(activeRole)}
                  disabled={toggleActiveMutation.isPending}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-sm font-semibold transition-all',
                    activeRole.is_active
                      ? 'text-amber-600 border-amber-500/20 hover:bg-amber-500/10'
                      : 'text-emerald-600 border-emerald-500/20 hover:bg-emerald-500/10',
                  )}
                >
                  {activeRole.is_active ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                  {activeRole.is_active ? 'Deactivate' : 'Activate'}
                </button>
              )}
              {canDeleteRole && (
                <button
                  onClick={() => onDeleteRole(activeRole)}
                  disabled={deleteMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-destructive/20 text-destructive text-sm font-semibold hover:bg-destructive/10 transition-all"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
            </div>
          )}
        </div>

        {isProtectedRole && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex items-center gap-2 text-sm text-amber-700 dark:text-amber-300">
            <Lock className="w-4 h-4 flex-shrink-0" />
            {activeRole?.role_type === 'system'
              ? 'This is a protected system role. Permissions can be viewed but assignment actions are disabled.'
              : 'Built-in roles are defined by the platform. Create a custom role to give your staff a tailored set of permissions.'}
          </div>
        )}

        {/* Tab nav */}
        <div className="flex items-center gap-1 rounded-2xl border border-border/40 p-1.5 bg-card/50 backdrop-blur-sm w-fit">
          {[
            { key: 'role-permissions', label: 'Direct Permissions', count: rolePermissions.length },
            { key: 'permission-groups', label: 'Permission Groups', count: permissionGroups.length },
            { key: 'role-groups', label: 'Group Assignments', count: assignedGroupSet.size },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as typeof activeTab)}
              className={cn(
                'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all',
                activeTab === tab.key ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {tab.label}
              <span className={cn('px-1.5 py-0.5 rounded text-[10px] font-bold', activeTab === tab.key ? 'bg-white/20' : 'bg-muted')}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Tab panels */}
        <div className="bg-card/60 backdrop-blur-sm border border-border/50 rounded-2xl p-6">

          {/* ── Tab: Role Permissions ── */}
          {activeTab === 'role-permissions' && (
            <div className="space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">Direct Permission Assignment</h2>
                  <p className="text-xs text-muted-foreground">{rolePermissions.length} direct + {assignedGroupPermissionsSet.size} inherited from groups</p>
                </div>
                {canListPermissions && (
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                    <input
                      value={permSearch}
                      onChange={(e) => setPermSearch(e.target.value)}
                      placeholder="Filter by code / module / action"
                      className="w-full md:w-72 pl-9 pr-3 py-2 rounded-xl border border-border/50 bg-background text-sm focus:ring-2 focus:ring-primary/20 outline-none"
                    />
                  </div>
                )}
              </div>

              {permissionsLoading || rolePermissionsLoading ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading permissions...
                </div>
              ) : (
                <div className="space-y-2">
                  {groupedPermissions.map(({ moduleName, resources }) => {
                    const isExpanded = expandedModules.has(moduleName);
                    const assignedCount = resources.flatMap(r => r.perms).filter(p => assignedPermissionSet.has(p.uuid)).length;
                    const totalCount = resources.flatMap(r => r.perms).length;

                    return (
                      <div key={moduleName} className="border border-border/40 rounded-xl overflow-hidden">
                        <button
                          onClick={() => toggleModule(moduleName)}
                          className="w-full flex items-center justify-between px-4 py-3 bg-muted/20 hover:bg-muted/40 transition-colors text-left"
                        >
                          <div className="flex items-center gap-3">
                            {isExpanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                            <span className="font-bold text-xs uppercase tracking-widest">{moduleName}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">{assignedCount}/{totalCount} assigned</span>
                            {assignedCount > 0 && (
                              <div className="w-16 h-1.5 rounded-full bg-muted overflow-hidden">
                                <div
                                  className="h-full bg-primary rounded-full transition-all"
                                  style={{ width: `${(assignedCount / totalCount) * 100}%` }}
                                />
                              </div>
                            )}
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="divide-y divide-border/30">
                            {resources.map(({ resource, perms }) => (
                              <div key={resource}>
                                <div className="px-4 py-2 bg-muted/10 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{resource}</div>
                                {perms.map((permission) => {
                                  const assigned = assignedPermissionSet.has(permission.uuid);
                                  const inherited = !rolePermissions.some((p) => p.uuid === permission.uuid) && assigned;
                                  const isMutating = assignPermissionMutation.isPending || revokePermissionMutation.isPending;
                                  return (
                                    <div
                                      key={permission.uuid}
                                      className={cn(
                                        'flex items-center justify-between px-4 py-2.5 gap-3 transition-colors',
                                        assigned ? 'bg-primary/3' : 'hover:bg-muted/10',
                                      )}
                                    >
                                      <div className="min-w-0">
                                        <p className="text-sm font-mono font-medium truncate">{permission.permission_code}</p>
                                        {permission.description && (
                                          <p className="text-[11px] text-muted-foreground">{permission.description}</p>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-2 flex-shrink-0">
                                        {inherited && (
                                          <span className="px-2 py-0.5 text-[10px] rounded border border-amber-500/30 bg-amber-500/10 text-amber-600 whitespace-nowrap">
                                            Via Group
                                          </span>
                                        )}
                                        <button
                                          onClick={() => onTogglePermission(permission)}
                                          disabled={!activeRole || isProtectedRole || inherited || isMutating || (!canAssignPermission && !assigned) || (!canRevokePermission && assigned)}
                                          className={cn(
                                            'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all disabled:opacity-40 disabled:cursor-not-allowed',
                                            assigned
                                              ? 'bg-rose-500/10 text-rose-600 border-rose-500/20 hover:bg-rose-500/20'
                                              : 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 hover:bg-emerald-500/20',
                                          )}
                                        >
                                          {assigned ? <X className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                                          {assigned ? 'Revoke' : 'Assign'}
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {groupedPermissions.length === 0 && !permissionsLoading && (
                    <div className="text-center py-10 text-muted-foreground text-sm">No permissions match your filter.</div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── Tab: Permission Groups ── */}
          {activeTab === 'permission-groups' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left: Group List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm">Groups</h3>
                  <input
                    value={groupSearch}
                    onChange={(e) => setGroupSearch(e.target.value)}
                    placeholder="Search groups"
                    className="w-36 rounded-lg border border-border/50 bg-background px-2 py-1 text-xs"
                  />
                </div>

                {/* Create Group inline */}
                {isCreateGroupOpen && (
                  <div className="rounded-xl border border-border/50 p-3 space-y-2 bg-muted/10">
                    <input
                      value={newGroupName}
                      onChange={(e) => setNewGroupName(e.target.value)}
                      placeholder="Group name"
                      className="w-full rounded-lg border border-border/50 bg-background px-2 py-1.5 text-sm"
                    />
                    <input
                      value={newGroupDescription}
                      onChange={(e) => setNewGroupDescription(e.target.value)}
                      placeholder="Description (optional)"
                      className="w-full rounded-lg border border-border/50 bg-background px-2 py-1.5 text-sm"
                    />
                    <div className="flex gap-2 justify-end">
                      <button
                        onClick={() => { setIsCreateGroupOpen(false); setNewGroupName(''); setNewGroupDescription(''); }}
                        className="text-xs px-2 py-1 rounded border border-border/50"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={onCreateGroup}
                        disabled={createPermissionGroup.isPending}
                        className="text-xs px-3 py-1 rounded bg-primary text-primary-foreground font-semibold"
                      >
                        {createPermissionGroup.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Create'}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  onClick={() => setIsCreateGroupOpen(true)}
                  className="w-full text-xs py-2 rounded-xl border border-dashed border-border/60 text-muted-foreground hover:border-primary/50 hover:text-primary transition-all flex items-center justify-center gap-1"
                >
                  <Plus className="w-3 h-3" /> New Group
                </button>

                {filteredGroups.map((group) => (
                  <div
                    key={group.uuid}
                    className={cn('p-3 rounded-xl border cursor-pointer transition-all', activeGroup?.uuid === group.uuid ? 'border-primary bg-primary/5 shadow-sm' : 'border-border/40 hover:border-border')}
                    onClick={() => setActiveGroupUuid(group.uuid)}
                  >
                    {editingGroupUuid === group.uuid ? (
                      <div className="space-y-2">
                        <input
                          value={editingGroupName}
                          onChange={(e) => setEditingGroupName(e.target.value)}
                          className="w-full rounded-lg border border-border/50 bg-background px-2 py-1 text-sm"
                        />
                        <input
                          value={editingGroupDescription}
                          onChange={(e) => setEditingGroupDescription(e.target.value)}
                          className="w-full rounded-lg border border-border/50 bg-background px-2 py-1 text-sm"
                          placeholder="Description"
                        />
                        <div className="flex gap-2 justify-end">
                          <button onClick={(e) => { e.stopPropagation(); setEditingGroupUuid(null); }} className="text-[11px] px-2 py-1 rounded border border-border/50">Cancel</button>
                          <button onClick={(e) => { e.stopPropagation(); saveEditGroup(); }} className="text-[11px] px-2 py-1 rounded bg-primary text-primary-foreground">Save</button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="font-semibold text-sm">{group.name}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{group.description || 'No description'}</p>
                        <p className="text-[10px] mt-1 text-muted-foreground">{(group.permissions || []).length} permissions</p>
                        <div className="mt-2 flex gap-2">
                          <button
                            onClick={(e) => { e.stopPropagation(); setEditingGroupUuid(group.uuid); setEditingGroupName(group.name); setEditingGroupDescription(group.description || ''); }}
                            className="text-[11px] px-2 py-1 rounded border border-border/50 hover:bg-muted"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); setGroupPendingDelete(group); }}
                            className="text-[11px] px-2 py-1 rounded border border-rose-500/30 text-rose-600 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>

              {/* Right: Group Permissions */}
              <div className="lg:col-span-2 space-y-4">
                {activeGroup ? (
                  <>
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-lg">{activeGroup.name}</h3>
                      <span className="text-xs text-muted-foreground">{(groupDetails?.permissions || []).length} permissions assigned</span>
                    </div>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                      <input
                        value={permSearch}
                        onChange={(e) => setPermSearch(e.target.value)}
                        placeholder="Filter permissions"
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-border/50 bg-background text-sm"
                      />
                    </div>
                    <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
                      {groupedPermissions.map(({ moduleName, resources }) => {
                        const assignedCount = resources.flatMap(r => r.perms).filter(p => groupPermissionSet.has(p.uuid)).length;
                        return (
                          <div key={`grp-${moduleName}`} className="border border-border/30 rounded-xl overflow-hidden">
                            <div className="flex items-center justify-between px-4 py-2 bg-muted/20">
                              <span className="text-xs font-bold uppercase tracking-wider">{moduleName}</span>
                              <span className="text-[10px] text-muted-foreground">{assignedCount} assigned</span>
                            </div>
                            {resources.map(({ resource, perms }) => (
                              <div key={`grp-${resource}`}>
                                <div className="px-3 py-1.5 bg-muted/10 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{resource}</div>
                                {perms.map((permission) => {
                                  const assigned = groupPermissionSet.has(permission.uuid);
                                  return (
                                    <div key={permission.uuid} className="flex items-center justify-between px-4 py-2 border-t border-border/20 hover:bg-muted/10 transition-colors">
                                      <span className="text-sm font-mono">{permission.permission_code}</span>
                                      <button
                                        onClick={() => onToggleGroupPermission(permission)}
                                        disabled={!activeGroup || addGroupPermissionMutation.isPending || removeGroupPermissionMutation.isPending}
                                        className={cn(
                                          'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all',
                                          assigned ? 'bg-rose-500/10 text-rose-600 border-rose-500/20' : 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
                                        )}
                                      >
                                        {assigned ? <X className="w-3 h-3" /> : <Check className="w-3 h-3" />}
                                        {assigned ? 'Remove' : 'Add'}
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="text-center py-12 text-muted-foreground text-sm">Select a group to manage its permissions.</div>
                )}
              </div>
            </div>
          )}

          {/* ── Tab: Role-Group Assignments ── */}
          {activeTab === 'role-groups' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <Link2 className="w-4 h-4" />
                  Group Assignments for "{activeRole?.name}"
                </h3>
                <p className="text-sm text-muted-foreground">
                  Assign permission groups. Users with this role inherit all group permissions.
                </p>
              </div>

              {groupsLoading || roleGroupsLoading ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading groups...
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {permissionGroups.map((group) => {
                    const assigned = assignedGroupSet.has(group.uuid);
                    const isMutating = assignGroupToRoleMutation.isPending || removeGroupFromRoleMutation.isPending;
                    return (
                      <div
                        key={group.uuid}
                        className={cn(
                          'p-4 rounded-xl border flex flex-col gap-3 transition-all',
                          assigned ? 'border-primary/30 bg-primary/5 shadow-sm' : 'border-border/40 hover:border-border',
                        )}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-sm leading-tight">{group.name}</p>
                            {assigned && <Check className="w-4 h-4 text-primary flex-shrink-0" />}
                          </div>
                          <p className="text-xs text-muted-foreground mt-1">{group.description || 'No description'}</p>
                          <p className="text-[10px] mt-1 text-muted-foreground font-medium">{(group.permissions || []).length} permissions</p>
                        </div>
                        <button
                          onClick={() => onToggleRoleGroup(group)}
                          disabled={!activeRole || isProtectedRole || isMutating}
                          className={cn(
                            'w-full text-xs font-bold py-1.5 rounded-lg border transition-all disabled:opacity-40',
                            assigned
                              ? 'bg-rose-500/10 text-rose-600 border-rose-500/20 hover:bg-rose-500/20'
                              : 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 hover:bg-emerald-500/20',
                          )}
                        >
                          {assigned ? 'Remove Group' : 'Assign Group'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
              {permissionGroups.length === 0 && !groupsLoading && (
                <div className="text-center py-10 text-muted-foreground text-sm">No permission groups defined yet.</div>
              )}
            </div>
          )}
        </div>

        {/* Role Form Modal */}
        <RoleFormModal
          open={isRoleModalOpen}
          onClose={() => setIsRoleModalOpen(false)}
          editingRole={editingRole}
          onSuccess={(role) => setActiveRoleUuid(role.uuid)}
        />

        <ConfirmActionModal
          open={Boolean(rolePendingDelete)}
          onClose={() => setRolePendingDelete(null)}
          onConfirm={confirmDeleteRole}
          pending={deleteMutation.isPending}
          title="Delete this role?"
          description={
            rolePendingDelete
              ? `Are you sure you want to delete "${rolePendingDelete.name}"?`
              : 'Are you sure you want to delete this role?'
          }
          confirmLabel="Delete Role"
          variant="destructive"
        />

        <ConfirmActionModal
          open={Boolean(groupPendingDelete)}
          onClose={() => setGroupPendingDelete(null)}
          onConfirm={confirmDeleteGroup}
          pending={deletePermissionGroup.isPending}
          title="Delete this permission group?"
          description={
            groupPendingDelete
              ? `Are you sure you want to delete "${groupPendingDelete.name}"?`
              : 'Are you sure you want to delete this permission group?'
          }
          confirmLabel="Delete Group"
          variant="destructive"
        />
      </div>
    );
  }

  // ── List View ──
  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Role Management</h1>
          <p className="text-muted-foreground mt-1">
            Create, edit, and configure roles with granular permissions and group assignments.
          </p>
        </div>
        <div className="flex gap-2">
          {canCreateRole && (
            <button
              onClick={onOpenCreateModal}
              className="inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
            >
              <Plus className="w-4 h-4 mr-2" />
              New Role
            </button>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          value={roleSearch}
          onChange={(e) => setRoleSearch(e.target.value)}
          placeholder="Search roles by name or type..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border/40 bg-background text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
        />
      </div>

      {/* Roles Table */}
      <div className="overflow-hidden rounded-2xl border border-border/40 bg-card/50 shadow-sm backdrop-blur-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted/50 border-b border-border/40">
            <tr>
              <th className="px-6 py-4 font-bold text-xs uppercase tracking-widest text-muted-foreground">Role</th>
              <th className="px-6 py-4 font-bold text-xs uppercase tracking-widest text-muted-foreground">Type</th>
              <th className="px-6 py-4 font-bold text-xs uppercase tracking-widest text-muted-foreground">Status</th>
              <th className="px-6 py-4 font-bold text-xs uppercase tracking-widest text-muted-foreground">Description</th>
              <th className="px-6 py-4 font-bold text-xs uppercase tracking-widest text-muted-foreground text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/30">
            {rolesLoading ? (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto text-muted-foreground" />
                  <p className="text-sm text-muted-foreground mt-2">Loading roles...</p>
                </td>
              </tr>
            ) : filteredRoles.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground text-sm">
                  {roleSearch ? `No roles match "${roleSearch}"` : 'No roles defined yet.'}
                </td>
              </tr>
            ) : (
              filteredRoles.map((role) => {
                const isSystem = role.role_type === 'system';
                return (
                  <tr key={role.uuid} className="group hover:bg-muted/20 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          'w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0',
                          isSystem ? 'bg-purple-500/10 text-purple-600' : 'bg-primary/10 text-primary',
                        )}>
                          {isSystem ? <Lock className="w-4 h-4" /> : <Shield className="w-4 h-4" />}
                        </div>
                        <div>
                          <p className="font-semibold">{role.name}</p>
                          {role.role_code && (
                            <p className="text-[10px] font-mono text-muted-foreground">{role.role_code}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={cn('px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border', ROLE_TYPE_COLORS[role.role_type])}>
                        {ROLE_TYPE_LABELS[role.role_type] || role.role_type}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={cn(
                        'px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border',
                        role.is_active ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' : 'bg-muted text-muted-foreground border-border',
                      )}>
                        {role.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-sm text-muted-foreground max-w-xs truncate">
                        {role.description || <span className="italic">No description</span>}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => onOpenDetail(role)}
                          title="Manage Permissions"
                          className="p-1.5 rounded-lg border border-border/40 text-muted-foreground hover:bg-primary/5 hover:text-primary transition-all"
                        >
                          <ShieldCheck className="w-4 h-4" />
                        </button>
                        {!isSystem && canUpdateRole && (
                          <button
                            onClick={() => onOpenEditModal(role)}
                            title="Edit Role"
                            className="p-1.5 rounded-lg border border-border/40 text-muted-foreground hover:bg-muted hover:text-foreground transition-all"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {!isSystem && canUpdateRole && (
                          <button
                            onClick={() => onToggleActive(role)}
                            disabled={toggleActiveMutation.isPending}
                            title={role.is_active ? 'Deactivate' : 'Activate'}
                            className={cn(
                              'p-1.5 rounded-lg border transition-all',
                              role.is_active
                                ? 'border-amber-500/20 text-amber-600 hover:bg-amber-500/10'
                                : 'border-emerald-500/20 text-emerald-600 hover:bg-emerald-500/10',
                            )}
                          >
                            {role.is_active ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                          </button>
                        )}
                        {!isSystem && canDeleteRole && (
                          <button
                            onClick={() => onDeleteRole(role)}
                            disabled={deleteMutation.isPending}
                            title="Delete Role"
                            className="p-1.5 rounded-lg border border-destructive/20 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-all"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {!rolesLoading && filteredRoles.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Showing {filteredRoles.length} of {roles.length} roles
        </p>
      )}

      {/* Role Form Modal */}
      <RoleFormModal
        open={isRoleModalOpen}
        onClose={() => setIsRoleModalOpen(false)}
        editingRole={editingRole}
        onSuccess={(role) => {
          setActiveRoleUuid(role.uuid);
        }}
      />

      <ConfirmActionModal
        open={Boolean(rolePendingDelete)}
        onClose={() => setRolePendingDelete(null)}
        onConfirm={confirmDeleteRole}
        pending={deleteMutation.isPending}
        title="Delete this role?"
        description={
          rolePendingDelete
            ? `Are you sure you want to delete "${rolePendingDelete.name}"?`
            : 'Are you sure you want to delete this role?'
        }
        confirmLabel="Delete Role"
        variant="destructive"
      />

      <ConfirmActionModal
        open={Boolean(groupPendingDelete)}
        onClose={() => setGroupPendingDelete(null)}
        onConfirm={confirmDeleteGroup}
        pending={deletePermissionGroup.isPending}
        title="Delete this permission group?"
        description={
          groupPendingDelete
            ? `Are you sure you want to delete "${groupPendingDelete.name}"?`
            : 'Are you sure you want to delete this permission group?'
        }
        confirmLabel="Delete Group"
        variant="destructive"
      />
    </div>
  );
}
