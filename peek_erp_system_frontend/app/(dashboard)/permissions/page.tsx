'use client';

import { FormEvent, useMemo, useState } from 'react';
import { usePermissions, useRoles } from '@/hooks/useRBAC';
import { usePermission } from '@/hooks/usePermission';
import { rbacService } from '@/services/rbac.service';
import { Permission, Role } from '@/types/rbac.types';
import { toast } from 'sonner';
import {
  AlertCircle,
  Plus,
  Search,
  Trash2,
  Pencil,
  ShieldAlert,
  Loader2,
  Check,
  X,
  ShieldCheck,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { cn } from '@/utils/cn';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

type PermissionForm = {
  layer: string;
  module: string;
  resource: string;
  action: string;
  description: string;
};

const DEFAULT_FORM: PermissionForm = {
  layer: 'BACKEND',
  module: '',
  resource: '',
  action: '',
  description: '',
};

// ─── RoleAssignmentRow ─────────────────────────────────────────────────────
// Fetches this specific role's permissions to accurately determine assignment state
function RoleAssignmentRow({
  role,
  permissionUuid,
  permissionCode,
  canAssign,
  canRevoke,
}: {
  role: Role;
  permissionUuid: string;
  permissionCode: string;
  canAssign: boolean;
  canRevoke: boolean;
}) {
  const queryClient = useQueryClient();
  const isSystem = role.role_type !== 'custom';

  // Fetch this role's permissions to determine if this permission is assigned
  const { data: rolePermissions = [], isLoading } = useQuery<Permission[]>({
    queryKey: ['rbac', 'role-permissions', role.uuid],
    queryFn: () => rbacService.getRolePermissions(role.uuid),
    enabled: Boolean(role.uuid),
    staleTime: 30 * 1000,
  });

  const isAssigned = rolePermissions.some((p) => p.uuid === permissionUuid);

  const assignMutation = useMutation({
    mutationFn: () => rbacService.assignRolePermissions(role.uuid, [permissionUuid]),
    onSuccess: async () => {
      toast.success(`Assigned to ${role.name}`);
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'role-permissions', role.uuid] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Assignment failed'),
  });

  const revokeMutation = useMutation({
    mutationFn: () => rbacService.revokeRolePermissions(role.uuid, [permissionUuid]),
    onSuccess: async () => {
      toast.success(`Revoked from ${role.name}`);
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'role-permissions', role.uuid] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Revocation failed'),
  });

  const isBusy = isLoading || assignMutation.isPending || revokeMutation.isPending;

  const handleToggle = () => {
    if (isSystem) return;
    if (isAssigned) {
      if (!canRevoke) { toast.error('You do not have permission to revoke'); return; }
      revokeMutation.mutate();
    } else {
      if (!canAssign) { toast.error('You do not have permission to assign'); return; }
      assignMutation.mutate();
    }
  };

  return (
    <div
      className={cn(
        'flex items-center justify-between p-4 rounded-2xl border transition-all',
        isAssigned ? 'border-primary/20 bg-primary/5' : 'border-border/40 bg-card/40 hover:border-border',
      )}
    >
      <div className="flex items-center gap-4">
        <div
          className={cn(
            'w-10 h-10 rounded-full flex items-center justify-center transition-colors flex-shrink-0',
            isLoading ? 'bg-muted' :
            isAssigned ? 'bg-primary text-primary-foreground' : 'bg-muted/60 text-muted-foreground',
          )}
        >
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : isAssigned ? (
            <Check className="w-5 h-5" />
          ) : (
            <ShieldAlert className="w-5 h-5" />
          )}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm tracking-tight">{role.name}</span>
            {isSystem && (
              <span className="px-1.5 py-0.5 rounded text-[8px] font-bold uppercase bg-amber-500/10 text-amber-600 border border-amber-500/20">
                System
              </span>
            )}
          </div>
          <p className="text-[10px] text-muted-foreground uppercase tracking-widest leading-none mt-1">
            {role.role_type} • {rolePermissions.length} permissions
          </p>
        </div>
      </div>

      <button
        onClick={handleToggle}
        disabled={isBusy || isSystem}
        className={cn(
          'inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold border transition-all disabled:opacity-50 disabled:cursor-not-allowed',
          isAssigned
            ? 'bg-destructive/10 text-destructive border-destructive/20 hover:bg-destructive/20'
            : 'bg-primary/10 text-primary border-primary/20 hover:bg-primary/20',
        )}
      >
        {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> :
          isAssigned ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />
        }
        {isAssigned ? 'Revoke' : 'Assign'}
      </button>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────
export default function PermissionsPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = usePermission();

  const canList = hasPermission('BACKEND:ADMINISTRATION:PERMISSION:LIST');
  const canCreate = hasPermission('BACKEND:ADMINISTRATION:PERMISSION:CREATE');
  const canUpdate = hasPermission('BACKEND:ADMINISTRATION:PERMISSION:UPDATE');
  const canDelete = hasPermission('BACKEND:ADMINISTRATION:PERMISSION:DELETE');
  const canAssign = hasPermission('BACKEND:ADMINISTRATION:ROLE_PERMISSION:ASSIGN');
  const canRevoke = hasPermission('BACKEND:ADMINISTRATION:ROLE_PERMISSION:REVOKE');

  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [page, setPage] = useState(1);
  const limit = 15;

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editing, setEditing] = useState<Permission | null>(null);
  const [assigningPermission, setAssigningPermission] = useState<Permission | null>(null);
  const [permissionPendingDelete, setPermissionPendingDelete] = useState<Permission | null>(null);
  const [permissionPendingReactivateUuid, setPermissionPendingReactivateUuid] = useState<string | null>(null);
  const [form, setForm] = useState<PermissionForm>(DEFAULT_FORM);
  const [roleSearch, setRoleSearch] = useState('');

  // Fetch all permissions (no server-side filter — we filter client-side for accuracy)
  const { data: allPermissions = [], isLoading, refetch } = usePermissions();
  const { data: roles = [], isLoading: rolesLoading } = useRoles();

  const reactivatePermissionMutation = useMutation({
    mutationFn: (uuid: string) => rbacService.reactivatePermission(uuid),
    onSuccess: async () => {
      toast.success('Permission reactivated successfully.');
      setPermissionPendingReactivateUuid(null);
      resetForm();
      await refetch();
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Failed to reactivate permission.');
    },
  });

  // ── Client-side filtering ──
  const filteredPermissions = useMemo(() => {
    return allPermissions.filter((p) => {
      const q = search.trim().toLowerCase();
      const matchesSearch = !q ||
        (p.permission_code?.toLowerCase() || '').includes(q) ||
        (p.module?.toLowerCase() || '').includes(q) ||
        (p.action?.toLowerCase() || '').includes(q) ||
        (p.resource?.toLowerCase() || '').includes(q) ||
        (p.description?.toLowerCase() || '').includes(q);

      const matchesModule = !moduleFilter ||
        (p.module || '').toUpperCase() === moduleFilter.toUpperCase();

      const matchesAction = !actionFilter ||
        (p.action || '').toUpperCase() === actionFilter.toUpperCase();

      return matchesSearch && matchesModule && matchesAction;
    });
  }, [allPermissions, search, moduleFilter, actionFilter]);

  const modules = useMemo(
    () => Array.from(new Set(allPermissions.map((p) => (p.module || '').toUpperCase()).filter(Boolean))).sort(),
    [allPermissions],
  );
  const actions = useMemo(
    () => Array.from(new Set(allPermissions.map((p) => (p.action || '').toUpperCase()).filter(Boolean))).sort(),
    [allPermissions],
  );

  // Reset page when filters change
  const handleSearchChange = (val: string) => { setSearch(val); setPage(1); };
  const handleModuleChange = (val: string) => { setModuleFilter(val); setPage(1); };
  const handleActionChange = (val: string) => { setActionFilter(val); setPage(1); };

  const totalPages = Math.max(1, Math.ceil(filteredPermissions.length / limit));
  const paginated = useMemo(() => {
    const start = (page - 1) * limit;
    return filteredPermissions.slice(start, start + limit);
  }, [filteredPermissions, page, limit]);

  // ── Form ──
  const resetForm = () => { setForm(DEFAULT_FORM); setEditing(null); setIsFormModalOpen(false); };

  const validateForm = () => {
    if (!form.layer || !form.module || !form.resource || !form.action) {
      toast.error('Layer, module, resource, and action are required.');
      return false;
    }
    return true;
  };

  const submitForm = async (e: FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;
    setIsSaving(true);
    try {
      if (editing) {
        await rbacService.updatePermission(editing.uuid, {
          layer: form.layer,
          module: form.module,
          resource: form.resource,
          action: form.action,
          description: form.description || undefined,
        });
        toast.success('Permission updated successfully.');
      } else {
        await rbacService.createPermission({
          layer: form.layer,
          module: form.module,
          resource: form.resource,
          action: form.action,
          description: form.description || undefined,
        });
        toast.success('Permission created successfully.');
      }
      resetForm();
      await refetch();
    } catch (error: any) {
      const errorCode = error?.response?.data?.errorCode;
      const deletedPermissionUuid = error?.response?.data?.data?.uuid;
      if (!editing && errorCode === 'PERMISSION_DELETED_EXISTS' && deletedPermissionUuid) {
        setPermissionPendingReactivateUuid(deletedPermissionUuid);
        return;
      }
      toast.error(error?.response?.data?.message || 'Failed to save permission.');
    } finally {
      setIsSaving(false);
    }
  };

  const startEdit = (permission: Permission) => {
    if (!canUpdate) return;
    setEditing(permission);
    setForm({
      layer: permission.layer || 'BACKEND',
      module: permission.module || '',
      resource: permission.resource || '',
      action: permission.action || '',
      description: permission.description || '',
    });
    setIsFormModalOpen(true);
  };

  const startAssign = (permission: Permission) => {
    setAssigningPermission(permission);
    setRoleSearch('');
    setIsAssignModalOpen(true);
  };

  const removePermission = async (permission: Permission) => {
    if (!canDelete) return;
    setPermissionPendingDelete(permission);
  };

  const confirmDeletePermission = async () => {
    if (!permissionPendingDelete) return;
    try {
      await rbacService.deletePermission(permissionPendingDelete.uuid);
      toast.success('Permission deleted.');
      setPermissionPendingDelete(null);
      await refetch();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Permission cannot be deleted.');
    }
  };

  const filteredRolesInModal = useMemo(() => {
    const q = roleSearch.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter((r) => r.name.toLowerCase().includes(q) || r.role_type.toLowerCase().includes(q));
  }, [roles, roleSearch]);

  // ── Access Gate ──
  if (!canList) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
        <ShieldAlert className="h-12 w-12 text-destructive animate-pulse" />
        <h2 className="text-xl font-bold tracking-tight">Access Restricted</h2>
        <p className="max-w-xs text-sm text-muted-foreground">
          You need the{' '}
          <code className="bg-muted px-1 rounded text-xs">BACKEND:ADMINISTRATION:PERMISSION:LIST</code>{' '}
          permission to manage the system registry.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">System Registry</h1>
          <p className="text-muted-foreground mt-1">
            Global permission dictionary for RBAC enforcement across all microservices.
          </p>
        </div>
        {canCreate && (
          <button
            onClick={() => { setEditing(null); setForm(DEFAULT_FORM); setIsFormModalOpen(true); }}
            className="inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
          >
            <Plus className="mr-2 h-4 w-4" />
            Define Permission
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-4 items-center bg-card/60 backdrop-blur-sm border border-border/40 p-4 rounded-2xl">
        <div className="relative lg:col-span-2">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            className="w-full rounded-xl border border-border/40 bg-background/50 py-2.5 pl-10 pr-3 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
            placeholder="Search by code, module, resource, or action..."
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
        </div>
        <select
          className="rounded-xl border border-border/40 bg-background/50 px-3 py-2.5 text-sm outline-none transition-all focus:ring-2 focus:ring-primary/20"
          value={moduleFilter}
          onChange={(e) => handleModuleChange(e.target.value)}
        >
          <option value="">All Services</option>
          {modules.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <select
          className="rounded-xl border border-border/40 bg-background/50 px-3 py-2.5 text-sm outline-none transition-all focus:ring-2 focus:ring-primary/20"
          value={actionFilter}
          onChange={(e) => handleActionChange(e.target.value)}
        >
          <option value="">All Actions</option>
          {actions.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>

      {/* Active filter chips */}
      {(moduleFilter || actionFilter || search) && (
        <div className="flex flex-wrap gap-2">
          {search && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
              Search: "{search}"
              <button onClick={() => handleSearchChange('')}><X className="w-3 h-3" /></button>
            </span>
          )}
          {moduleFilter && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-muted text-muted-foreground border border-border/40">
              Module: {moduleFilter}
              <button onClick={() => handleModuleChange('')}><X className="w-3 h-3" /></button>
            </span>
          )}
          {actionFilter && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-muted text-muted-foreground border border-border/40">
              Action: {actionFilter}
              <button onClick={() => handleActionChange('')}><X className="w-3 h-3" /></button>
            </span>
          )}
          <span className="text-xs text-muted-foreground self-center">
            {filteredPermissions.length} of {allPermissions.length} entries
          </span>
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-border/40 bg-card/50 shadow-sm backdrop-blur-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted/50 border-b border-border/40 sticky top-0 z-10">
            <tr>
              <th className="px-6 py-4 font-bold text-xs uppercase tracking-widest text-muted-foreground">Permission Code</th>
              <th className="px-6 py-4 font-bold text-xs uppercase tracking-widest text-muted-foreground">Context (Mod/Res)</th>
              <th className="px-6 py-4 font-bold text-xs uppercase tracking-widest text-muted-foreground">Action</th>
              <th className="px-6 py-4 font-bold text-xs uppercase tracking-widest text-muted-foreground">Description</th>
              <th className="px-6 py-4 font-bold text-xs uppercase tracking-widest text-muted-foreground text-right">Operations</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/30">
            {isLoading ? (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
                  Synchronizing registry...
                </td>
              </tr>
            ) : paginated.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                  {search || moduleFilter || actionFilter
                    ? 'No permissions match the current filters.'
                    : 'No permissions defined in the registry.'}
                </td>
              </tr>
            ) : (
              paginated.map((permission) => (
                <tr key={permission.uuid} className="group hover:bg-muted/20 transition-colors">
                  <td className="px-6 py-4">
                    <span className="font-mono text-xs bg-muted/60 px-2 py-1 rounded-md border border-border/30 whitespace-nowrap">
                      {permission.permission_code}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className="font-semibold text-xs uppercase tracking-wide">{permission.module}</span>
                      <span className="text-[10px] text-muted-foreground uppercase">{permission.resource}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-xs font-bold uppercase tracking-widest text-primary/80">
                      {permission.action}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <p className="max-w-xs truncate text-muted-foreground italic text-xs">
                      {permission.description || 'No description provided'}
                    </p>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex justify-end gap-1.5">
                      <button
                        onClick={() => startAssign(permission)}
                        title="Manage Role Assignments"
                        className="p-1.5 rounded-lg border border-border/40 text-muted-foreground hover:bg-primary/5 hover:text-primary transition-all"
                      >
                        <ShieldCheck className="h-4 w-4" />
                      </button>
                      {canUpdate && (
                        <button
                          onClick={() => startEdit(permission)}
                          title="Edit Permission"
                          className="p-1.5 rounded-lg border border-border/40 text-muted-foreground hover:bg-muted hover:text-foreground transition-all"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => removePermission(permission)}
                          title="Delete Permission"
                          className="p-1.5 rounded-lg border border-destructive/20 text-muted-foreground hover:bg-destructive/5 hover:text-destructive transition-all"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between pb-10">
        <div className="text-xs text-muted-foreground font-medium">
          Showing{' '}
          <span className="text-foreground">{filteredPermissions.length === 0 ? 0 : (page - 1) * limit + 1}</span>
          {' '}to{' '}
          <span className="text-foreground">{Math.min(page * limit, filteredPermissions.length)}</span>
          {' '}of{' '}
          <span className="text-foreground font-bold">{filteredPermissions.length}</span>
          {allPermissions.length !== filteredPermissions.length && (
            <span className="text-muted-foreground"> (filtered from {allPermissions.length})</span>
          )}
        </div>
        <div className="flex items-center gap-1.5 font-semibold">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/40 disabled:opacity-30 hover:bg-muted transition-all"
          >
            ←
          </button>
          <div className="flex h-8 items-center gap-1 px-3 text-xs border border-border/40 rounded-lg bg-muted/20">
            Page <span className="text-primary">{page}</span> of {totalPages}
          </div>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/40 disabled:opacity-30 hover:bg-muted transition-all"
          >
            →
          </button>
        </div>
      </div>

      {/* ── Create/Edit Modal ── */}
      <Modal
        open={isFormModalOpen}
        onClose={resetForm}
        title={editing ? 'Modify Permission' : 'Define New Permission'}
        description={
          editing
            ? `Adjusting properties for ${editing.permission_code}`
            : 'Register a new granular permission string in the system dictionary.'
        }
        size="lg"
      >
        <form onSubmit={submitForm} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Layer <span className="text-destructive">*</span>
              </label>
              <select
                className="w-full rounded-xl border border-border/50 bg-background/50 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none"
                value={form.layer}
                onChange={(e) => setForm((f) => ({ ...f, layer: e.target.value }))}
              >
                <option value="BACKEND">BACKEND</option>
                <option value="FRONTEND">FRONTEND</option>
                <option value="UI">UI</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Module <span className="text-destructive">*</span>
              </label>
              <input
                className="w-full rounded-xl border border-border/50 bg-background/50 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none"
                placeholder="e.g. RETAIL, ADMINISTRATION"
                value={form.module}
                onChange={(e) => setForm((f) => ({ ...f, module: e.target.value.toUpperCase() }))}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Resource <span className="text-destructive">*</span>
              </label>
              <input
                className="w-full rounded-xl border border-border/50 bg-background/50 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none"
                placeholder="e.g. PRODUCT, INVOICE"
                value={form.resource}
                onChange={(e) => setForm((f) => ({ ...f, resource: e.target.value.toUpperCase() }))}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Action <span className="text-destructive">*</span>
              </label>
              <input
                className="w-full rounded-xl border border-border/50 bg-background/50 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none"
                placeholder="e.g. CREATE, LIST, APPROVE"
                value={form.action}
                onChange={(e) => setForm((f) => ({ ...f, action: e.target.value.toUpperCase() }))}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Description
            </label>
            <textarea
              rows={3}
              className="w-full rounded-xl border border-border/50 bg-background/50 px-3 py-2.5 text-sm resize-none focus:ring-2 focus:ring-primary/20 outline-none"
              placeholder="Describe what this permission grants access to..."
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>

          {(form.layer && form.module && form.resource && form.action) && (
            <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
              <p className="text-xs text-muted-foreground mb-1">Preview</p>
              <code className="text-sm font-mono font-bold text-primary">
                {[form.layer, form.module, form.resource, form.action].filter(Boolean).join(':')}
              </code>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-border/40">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 text-sm font-semibold rounded-xl border border-border/40 hover:bg-muted transition-all"
            >
              Discard
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-2 text-sm font-bold rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50"
            >
              {isSaving ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving...
                </span>
              ) : editing ? 'Update Definition' : 'Commit to Registry'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Role Assignment Modal ── */}
      <Modal
        open={isAssignModalOpen}
        onClose={() => { setIsAssignModalOpen(false); setAssigningPermission(null); }}
        title="Role Assignment Manager"
        description={
          assigningPermission
            ? `Manage which roles carry the ${assigningPermission.permission_code} permission.`
            : ''
        }
        size="lg"
      >
        <div className="space-y-5">
          <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3">
            <p className="text-xs text-amber-700 dark:text-amber-300 leading-relaxed">
              Assignments apply immediately. Users with assigned roles will gain or lose access at next action.
              System roles cannot be modified.
            </p>
          </div>

          {/* Role search in modal */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <input
              value={roleSearch}
              onChange={(e) => setRoleSearch(e.target.value)}
              placeholder="Filter roles..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-border/40 bg-background text-sm focus:ring-2 focus:ring-primary/20 outline-none"
            />
          </div>

          <div className="space-y-3 max-h-[400px] overflow-y-auto pr-1">
            {rolesLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-10 justify-center">
                <Loader2 className="h-4 w-4 animate-spin" />
                Querying system roles...
              </div>
            ) : filteredRolesInModal.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">No roles match your filter.</div>
            ) : (
              filteredRolesInModal.map((role) => (
                <RoleAssignmentRow
                  key={role.uuid}
                  role={role}
                  permissionUuid={assigningPermission?.uuid ?? ''}
                  permissionCode={assigningPermission?.permission_code ?? ''}
                  canAssign={canAssign}
                  canRevoke={canRevoke}
                />
              ))
            )}
          </div>

          <div className="flex justify-end pt-4 border-t border-border/40">
            <button
              onClick={() => { setIsAssignModalOpen(false); setAssigningPermission(null); }}
              className="px-6 py-2 text-sm font-bold rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 transition-transform active:scale-95"
            >
              Done
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmActionModal
        open={Boolean(permissionPendingDelete)}
        onClose={() => setPermissionPendingDelete(null)}
        onConfirm={confirmDeletePermission}
        title="Delete this permission?"
        description={
          permissionPendingDelete
            ? `Are you sure you want to delete \"${permissionPendingDelete.permission_code}\"? This will remove it from all roles.`
            : 'Are you sure you want to delete this permission?'
        }
        confirmLabel="Delete Permission"
        variant="destructive"
      />

      <ConfirmActionModal
        open={Boolean(permissionPendingReactivateUuid)}
        onClose={() => setPermissionPendingReactivateUuid(null)}
        onConfirm={() => {
          if (!permissionPendingReactivateUuid) return;
          reactivatePermissionMutation.mutate(permissionPendingReactivateUuid);
        }}
        pending={reactivatePermissionMutation.isPending}
        title="Reactivate existing permission?"
        description="This item already exists but is inactive. Do you want to reactivate it?"
        confirmLabel="Reactivate"
        variant="reactivate"
      />
    </div>
  );
}
