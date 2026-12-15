'use client';

import React, { useMemo, useState, useRef, useEffect } from 'react';
import {
  Users as UsersIcon,
  Plus,
  Mail,
  Edit3,
  Trash2,
  Shield,
  ShieldAlert,
  Loader2,
  UserCheck,
  MoreHorizontal,
  Lock,
  UserX,
  UserCog,
  Check,
  X,
  Eye,
  EyeOff,
  Search,
  ChevronDown,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { userService } from '@/services/user.service';
import { rbacService } from '@/services/rbac.service';
import { AuthUser } from '@/types/auth.types';
import { Role } from '@/types/rbac.types';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';
import { usePermission } from '@/hooks/usePermission';
import { useBusinessStore } from '@/store/business.store';

/**
 * Branch choices for a role assignment. Branch-limited actors (branch managers) only
 * see their own branch; owners may also assign business-wide ("All branches").
 */
function useAssignableBranches() {
  const { availableBranches, activeBranch } = useBusinessStore();
  const { roles } = usePermission();
  const canAssignBusinessWide = roles.some((r) =>
    ['SYSTEM', 'SUPER_ADMIN', 'ADMIN', 'OWNER'].includes(r),
  );
  const defaultBranch = canAssignBusinessWide ? '' : activeBranch?.uuid || availableBranches[0]?.uuid || '';
  return { availableBranches, canAssignBusinessWide, defaultBranch };
}
import { Modal } from '@/components/ui/Modal';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';

// ─── Helpers ───────────────────────────────────────────────────────────────
const getErrorMessage = (error: unknown, fallback: string) => {
  if (typeof error === 'object' && error && 'response' in error) {
    const r = (error as { response?: { data?: { message?: string } } }).response;
    if (r?.data?.message) return r.data.message;
  }
  return fallback;
};

const STATUS_COLORS: Record<string, string> = {
  active: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  inactive: 'bg-muted text-muted-foreground border-border/50',
  locked: 'bg-rose-500/10 text-rose-600 border-rose-500/20',
};

const ROLE_TYPE_COLORS: Record<string, string> = {
  system: 'bg-red-500/10 text-red-600 border-red-500/20',
  super_admin: 'bg-purple-500/10 text-purple-600 border-purple-500/20',
  admin: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  owner: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  branch_manager: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  custom: 'bg-muted text-muted-foreground border-border',
};

const getUserInitials = (user: AuthUser) =>
  `${user.first_name?.[0] || ''}${user.last_name?.[0] || ''}`.toUpperCase() ||
  user.username?.[0]?.toUpperCase() ||
  '?';

// ─── InviteUserModal ───────────────────────────────────────────────────────
interface InviteUserModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

function InviteUserModal({ open, onClose, onSuccess }: InviteUserModalProps) {
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [accountType, setAccountType] = useState<'external' | 'internal'>('external');
  const [roleUuid, setRoleUuid] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const { availableBranches, canAssignBusinessWide, defaultBranch } = useAssignableBranches();
  const [branchUuid, setBranchUuid] = useState(defaultBranch);

  const { data: roles = [] } = useQuery<Role[]>({
    queryKey: ['rbac', 'roles'],
    queryFn: () => rbacService.getRoles(),
  });

  const assignableRoles = roles.filter((r) => r.role_type !== 'system');

  const createMutation = useMutation({
    mutationFn: () =>
      userService.createUser({
        email,
        username,
        password,
        first_name: firstName || undefined,
        last_name: lastName || undefined,
        account_type: accountType,
        role_uuid: roleUuid || undefined,
        branch_uuid: roleUuid ? branchUuid || undefined : undefined,
      }),
    onSuccess: () => {
      toast.success('User created successfully');
      onSuccess();
      handleClose();
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to create user')),
  });

  const handleClose = () => {
    setEmail('');
    setUsername('');
    setPassword('');
    setFirstName('');
    setLastName('');
    setAccountType('external');
    setRoleUuid('');
    setShowPassword(false);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !username.trim() || !password.trim()) {
      toast.error('Email, username, and password are required');
      return;
    }
    createMutation.mutate();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Invite New User"
      description="Create a new user account and optionally assign an initial role."
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              First Name
            </label>
            <input
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Jane"
              className="w-full rounded-xl border border-border/50 bg-background/60 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Last Name
            </label>
            <input
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Doe"
              className="w-full rounded-xl border border-border/50 bg-background/60 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Email <span className="text-destructive">*</span>
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="jane@example.com"
            required
            className="w-full rounded-xl border border-border/50 bg-background/60 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Username <span className="text-destructive">*</span>
          </label>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="janedoe"
            required
            className="w-full rounded-xl border border-border/50 bg-background/60 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
          />
          <p className="text-[11px] text-muted-foreground">3–32 chars, letters, numbers, _ . -</p>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Password <span className="text-destructive">*</span>
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 8 chars with upper, lower, number & symbol"
              required
              className="w-full rounded-xl border border-border/50 bg-background/60 px-3 py-2.5 pr-10 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            User will be required to change password on first login.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Account Type
            </label>
            <select
              value={accountType}
              onChange={(e) => setAccountType(e.target.value as 'external' | 'internal')}
              className="w-full rounded-xl border border-border/50 bg-background/60 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
            >
              <option value="external">External</option>
              <option value="internal">Internal</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Assign Role
            </label>
            <select
              value={roleUuid}
              onChange={(e) => setRoleUuid(e.target.value)}
              className="w-full rounded-xl border border-border/50 bg-background/60 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
            >
              <option value="">— No role —</option>
              {assignableRoles.map((r) => (
                <option key={r.uuid} value={r.uuid}>
                  {r.name}
                </option>
              ))}
            </select>
            {roleUuid && (
            <select
              value={branchUuid}
              onChange={(e) => setBranchUuid(e.target.value)}
              className="mt-2 w-full rounded-xl border border-border/50 bg-background/60 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
              title="Branch for this role"
            >
              {canAssignBusinessWide && <option value="">All branches</option>}
              {availableBranches.map((b) => (
                <option key={b.uuid} value={b.uuid}>
                  {b.name}
                </option>
              ))}
            </select>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-2 border-t border-border/40">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 text-sm font-semibold rounded-xl border border-border/40 hover:bg-muted transition-all"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="inline-flex items-center gap-2 px-6 py-2 text-sm font-bold rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50"
          >
            {createMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Create User
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ─── EditUserModal ─────────────────────────────────────────────────────────
interface EditUserModalProps {
  open: boolean;
  onClose: () => void;
  user: AuthUser | null;
  onSuccess: () => void;
}

function EditUserModal({ open, onClose, user, onSuccess }: EditUserModalProps) {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive' | 'locked'>('active');

  useEffect(() => {
    if (open && user) {
      setUsername(user.username || '');
      setEmail(user.email || '');
      setFirstName(user.first_name || '');
      setLastName(user.last_name || '');
      setStatus((user.status?.toLowerCase() as 'active' | 'inactive' | 'locked') || 'active');
    }
  }, [open, user]);

  const updateMutation = useMutation({
    mutationFn: () =>
      userService.updateUser(user!.uuid, { username, email, first_name: firstName, last_name: lastName, status }),
    onSuccess: () => {
      toast.success('User updated successfully');
      onSuccess();
      onClose();
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to update user')),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    updateMutation.mutate();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Edit User: ${user?.username}`}
      description="Update user profile information and account status."
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              First Name
            </label>
            <input
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="w-full rounded-xl border border-border/50 bg-background/60 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Last Name
            </label>
            <input
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="w-full rounded-xl border border-border/50 bg-background/60 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Email
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-border/50 bg-background/60 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Username
          </label>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full rounded-xl border border-border/50 bg-background/60 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Status
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'active' | 'inactive' | 'locked')}
            className="w-full rounded-xl border border-border/50 bg-background/60 px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="locked">Locked</option>
          </select>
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
            disabled={updateMutation.isPending}
            className="inline-flex items-center gap-2 px-6 py-2 text-sm font-bold rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50"
          >
            {updateMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Changes
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ─── ManageRolesModal ──────────────────────────────────────────────────────
interface ManageRolesModalProps {
  open: boolean;
  onClose: () => void;
  user: AuthUser | null;
}

function ManageRolesModal({ open, onClose, user }: ManageRolesModalProps) {
  const queryClient = useQueryClient();
  const [selectedRoleUuid, setSelectedRoleUuid] = useState('');
  const { availableBranches, canAssignBusinessWide, defaultBranch } = useAssignableBranches();
  const [selectedBranchUuid, setSelectedBranchUuid] = useState(defaultBranch);

  const { data: assignments = [], isLoading: assignmentsLoading } = useQuery<any[]>({
    queryKey: ['user-role-assignments', user?.uuid],
    queryFn: () => rbacService.getUserRoleAssignments(user!.uuid),
    enabled: open && Boolean(user?.uuid),
  });

  const { data: allRoles = [] } = useQuery<Role[]>({
    queryKey: ['rbac', 'roles'],
    queryFn: () => rbacService.getRoles(),
    enabled: open,
  });

  const assignedRoleUuids = new Set(assignments.map((a: any) => a.role_uuid || a.role?.uuid));
  const availableRoles = allRoles.filter(
    (r) => r.role_type !== 'system' && !assignedRoleUuids.has(r.uuid),
  );

  const assignMutation = useMutation({
    mutationFn: () =>
      rbacService.assignRoleToUser({
        target_user_uuid: user!.uuid,
        role_uuid: selectedRoleUuid,
        branch_uuid: selectedBranchUuid || undefined,
      }),
    onSuccess: async () => {
      toast.success('Role assigned');
      setSelectedRoleUuid('');
      await queryClient.invalidateQueries({ queryKey: ['user-role-assignments', user?.uuid] });
      await queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to assign role')),
  });

  const revokeMutation = useMutation({
    mutationFn: ({ roleUuid, branchUuid }: { roleUuid: string; branchUuid?: string | null }) =>
      rbacService.revokeUserRole(user!.uuid, roleUuid, branchUuid),
    onSuccess: async () => {
      toast.success('Role revoked');
      await queryClient.invalidateQueries({ queryKey: ['user-role-assignments', user?.uuid] });
      await queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to revoke role')),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Manage Roles: ${user?.first_name || user?.username}`}
      description="View, assign, and revoke roles for this user."
      size="md"
    >
      <div className="space-y-5">
        {/* Current roles */}
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Assigned Roles
          </h3>
          {assignmentsLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-4 justify-center">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading...
            </div>
          ) : assignments.length === 0 ? (
            <p className="text-sm text-muted-foreground italic py-3 text-center border border-dashed border-border/50 rounded-xl">
              No roles assigned yet.
            </p>
          ) : (
            <div className="space-y-2">
              {assignments.map((a: any) => {
                const role = a.role;
                const roleUuid = a.role_uuid || role?.uuid;
                return (
                  <div
                    key={a.uuid}
                    className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-border/40 bg-muted/10"
                  >
                    <div className="flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-primary/60" />
                      <span className="text-sm font-semibold">{role?.name || roleUuid}</span>
                      {role?.role_type && (
                        <span
                          className={cn(
                            'px-1.5 py-0.5 text-[9px] font-bold uppercase rounded border',
                            ROLE_TYPE_COLORS[role.role_type],
                          )}
                        >
                          {role.role_type.replace('_', ' ')}
                        </span>
                      )}
                      {a.branch && (
                        <span className="text-[10px] text-muted-foreground">
                          @ {a.branch.name}
                        </span>
                      )}
                    </div>
                    <button
                      onClick={() => revokeMutation.mutate({ roleUuid, branchUuid: a.branch_uuid })}
                      disabled={revokeMutation.isPending}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border bg-rose-500/10 text-rose-600 border-rose-500/20 hover:bg-rose-500/20 transition-all disabled:opacity-50"
                    >
                      <X className="w-3 h-3" />
                      Revoke
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Assign new role */}
        <div className="space-y-2 pt-2 border-t border-border/40">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Assign New Role
          </h3>
          <div className="flex gap-2">
            <select
              value={selectedRoleUuid}
              onChange={(e) => setSelectedRoleUuid(e.target.value)}
              className="flex-1 rounded-xl border border-border/50 bg-background/60 px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
            >
              <option value="">— Select a role —</option>
              {availableRoles.map((r) => (
                <option key={r.uuid} value={r.uuid}>
                  {r.name} ({r.role_type.replace('_', ' ')})
                </option>
              ))}
            </select>
            <select
              value={selectedBranchUuid}
              onChange={(e) => setSelectedBranchUuid(e.target.value)}
              className="w-40 rounded-xl border border-border/50 bg-background/60 px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
              title="Branch for this role"
            >
              {canAssignBusinessWide && <option value="">All branches</option>}
              {availableBranches.map((b) => (
                <option key={b.uuid} value={b.uuid}>
                  {b.name}
                </option>
              ))}
            </select>
            <button
              onClick={() => assignMutation.mutate()}
              disabled={!selectedRoleUuid || assignMutation.isPending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold bg-primary text-primary-foreground shadow-sm disabled:opacity-40 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              {assignMutation.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              Assign
            </button>
          </div>
          {availableRoles.length === 0 && !assignmentsLoading && (
            <p className="text-[11px] text-muted-foreground">All available roles are already assigned.</p>
          )}
        </div>

        <div className="flex justify-end pt-1">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold rounded-xl border border-border/40 hover:bg-muted transition-all"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Actions Dropdown ──────────────────────────────────────────────────────
interface ActionsDropdownProps {
  user: AuthUser;
  onEdit: () => void;
  onDelete: () => void;
  onManageRoles: () => void;
  onActivate: () => void;
  onDeactivate: () => void;
  onLock: () => void;
  canUpdate: boolean;
  canDelete: boolean;
}

function ActionsDropdown({
  user,
  onEdit,
  onDelete,
  onManageRoles,
  onActivate,
  onDeactivate,
  onLock,
  canUpdate,
  canDelete,
}: ActionsDropdownProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const status = user.status?.toLowerCase();
  const isSystem = user.account_type === 'system';

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="p-1.5 rounded-lg border border-border/40 text-muted-foreground hover:bg-muted hover:text-foreground transition-all"
        title="More actions"
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 min-w-[180px] rounded-xl border border-border/50 bg-card shadow-xl p-1 animate-in fade-in slide-in-from-top-2 duration-150">
          <button
            onClick={() => { setOpen(false); onManageRoles(); }}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm hover:bg-muted transition-colors text-left"
          >
            <UserCog className="w-3.5 h-3.5 text-primary" />
            Manage Roles
          </button>

          {!isSystem && canUpdate && (
            <>
              <div className="my-1 border-t border-border/40" />
              {status !== 'active' && (
                <button
                  onClick={() => { setOpen(false); onActivate(); }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm hover:bg-muted transition-colors text-left text-emerald-600"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Activate
                </button>
              )}
              {status === 'active' && (
                <button
                  onClick={() => { setOpen(false); onDeactivate(); }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm hover:bg-muted transition-colors text-left text-amber-600"
                >
                  <UserX className="w-3.5 h-3.5" />
                  Deactivate
                </button>
              )}
              {status !== 'locked' && (
                <button
                  onClick={() => { setOpen(false); onLock(); }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm hover:bg-muted transition-colors text-left text-rose-600"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Lock Account
                </button>
              )}
            </>
          )}

          {!isSystem && (canUpdate || canDelete) && (
            <>
              <div className="my-1 border-t border-border/40" />
              {canUpdate && (
                <button
                  onClick={() => { setOpen(false); onEdit(); }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm hover:bg-muted transition-colors text-left"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Profile
                </button>
              )}
              {canDelete && (
                <button
                  onClick={() => { setOpen(false); onDelete(); }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm hover:bg-muted transition-colors text-left text-destructive"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete User
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────
export default function UsersPage() {
  const { hasPermission } = usePermission();
  const queryClient = useQueryClient();

  // ── Permission Gates ──
  const canListUsers = hasPermission('BACKEND:ADMINISTRATION:USER:LIST');
  const canCreateUser = hasPermission('BACKEND:ADMINISTRATION:USER:CREATE');
  const canUpdateUser = hasPermission('BACKEND:ADMINISTRATION:USER:UPDATE');
  const canDeleteUser = hasPermission('BACKEND:ADMINISTRATION:USER:DELETE');

  // ── State ──
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AuthUser | null>(null);
  const [deletingUser, setDeletingUser] = useState<AuthUser | null>(null);
  const [managingRolesUser, setManagingRolesUser] = useState<AuthUser | null>(null);

  // ── Data ──
  const {
    data: users = [],
    isLoading,
    error,
    refetch,
  } = useQuery<AuthUser[]>({
    queryKey: ['users', statusFilter],
    queryFn: () => userService.getUsers(statusFilter ? { status: statusFilter } : undefined),
  });

  // ── Mutations ──
  const deleteMutation = useMutation({
    mutationFn: (uuid: string) => userService.deleteUser(uuid),
    onSuccess: async () => {
      toast.success('User deleted successfully');
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      setDeletingUser(null);
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to delete user')),
  });

  const activateMutation = useMutation({
    mutationFn: (uuid: string) => userService.activateUser(uuid),
    onSuccess: async () => {
      toast.success('User activated');
      await queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to activate user')),
  });

  const deactivateMutation = useMutation({
    mutationFn: (uuid: string) => userService.deactivateUser(uuid),
    onSuccess: async () => {
      toast.success('User deactivated');
      await queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to deactivate user')),
  });

  const lockMutation = useMutation({
    mutationFn: (uuid: string) => userService.lockUser(uuid),
    onSuccess: async () => {
      toast.success('Account locked');
      await queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to lock account')),
  });

  // ── Filtered data ──
  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.email?.toLowerCase().includes(q) ||
        u.username?.toLowerCase().includes(q) ||
        `${u.first_name} ${u.last_name}`.toLowerCase().includes(q),
    );
  }, [users, search]);

  // ── Stats ──
  const activeCount = users.filter((u) => u.status?.toLowerCase() === 'active').length;
  const lockedCount = users.filter((u) => u.status?.toLowerCase() === 'locked').length;
  const privilegedCount = users.filter((u) =>
    u.userRoles?.some(
      (ur) =>
        ur.role.role_type === 'super_admin' ||
        ur.role.role_type === 'admin' ||
        ur.role.role_type === 'system',
    ),
  ).length;

  // ── Access Gate ──
  if (!canListUsers) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center">
          <ShieldAlert className="w-8 h-8 text-destructive" />
        </div>
        <h2 className="text-xl font-bold">Unauthorized Access</h2>
        <p className="text-muted-foreground max-w-sm text-sm">
          You need the{' '}
          <code className="bg-muted px-1 rounded text-xs">
            BACKEND:ADMINISTRATION:USER:LIST
          </code>{' '}
          permission to access this page.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-muted-foreground mb-1">
            <ShieldAlert className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold uppercase tracking-widest">Access Management</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Team Members</h1>
          <p className="text-muted-foreground mt-1">
            Manage platform users, roles, and administrative permissions.
          </p>
        </div>
        {canCreateUser && (
          <button
            onClick={() => setIsInviteOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary rounded-xl text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            Invite New User
          </button>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Users', value: users.length, icon: UsersIcon, color: 'primary' },
          { label: 'Active', value: activeCount, icon: UserCheck, color: 'emerald' },
          { label: 'Locked', value: lockedCount, icon: Lock, color: 'rose' },
          { label: 'Privileged', value: privilegedCount, icon: Shield, color: 'purple' },
        ].map((stat) => (
          <div
            key={stat.label}
            className="p-5 rounded-2xl border border-border/40 bg-card/60 backdrop-blur-sm shadow-sm"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1">
                  {stat.label}
                </p>
                <h3 className="text-2xl font-bold">{stat.value}</h3>
              </div>
              <div
                className={cn(
                  'p-2.5 rounded-xl border',
                  stat.color === 'emerald'
                    ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                    : stat.color === 'rose'
                    ? 'bg-rose-500/10 text-rose-600 border-rose-500/20'
                    : stat.color === 'purple'
                    ? 'bg-purple-500/10 text-purple-600 border-purple-500/20'
                    : 'bg-primary/10 text-primary border-primary/20',
                )}
              >
                <stat.icon className="w-4 h-4" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or username..."
            className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-border/40 bg-background text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
          />
        </div>
        <div className="relative">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="appearance-none pl-3 pr-8 py-2.5 rounded-xl border border-border/40 bg-background text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="locked">Locked</option>
          </select>
          <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-border/40 bg-card/50 shadow-sm backdrop-blur-sm">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
              Loading users...
            </p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-16 text-center gap-4">
            <ShieldAlert className="w-10 h-10 text-destructive opacity-30" />
            <div>
              <p className="font-bold text-destructive">Failed to load users</p>
              <p className="text-sm text-muted-foreground mt-1">
                Check your permissions or API connectivity.
              </p>
            </div>
            <button
              onClick={() => refetch()}
              className="px-5 py-2 rounded-xl border border-border/40 text-sm font-semibold hover:bg-muted transition-all"
            >
              Retry
            </button>
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 border-b border-border/40">
              <tr>
                <th className="px-5 py-3.5 font-bold text-xs uppercase tracking-widest text-muted-foreground">
                  User
                </th>
                <th className="px-5 py-3.5 font-bold text-xs uppercase tracking-widest text-muted-foreground">
                  Contact
                </th>
                <th className="px-5 py-3.5 font-bold text-xs uppercase tracking-widest text-muted-foreground">
                  Roles
                </th>
                <th className="px-5 py-3.5 font-bold text-xs uppercase tracking-widest text-muted-foreground">
                  Status
                </th>
                <th className="px-5 py-3.5 font-bold text-xs uppercase tracking-widest text-muted-foreground">
                  Type
                </th>
                <th className="px-5 py-3.5 font-bold text-xs uppercase tracking-widest text-muted-foreground text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-muted-foreground text-sm">
                    {search ? `No users match "${search}"` : 'No users found.'}
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const roles = user.userRoles?.map((ur) => ur.role) || [];
                  const status = (user.status || 'inactive').toLowerCase();
                  const isSystem = user.account_type === 'system';

                  return (
                    <tr key={user.uuid} className="hover:bg-muted/20 transition-colors group">
                      {/* User */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-bold text-sm flex-shrink-0">
                            {getUserInitials(user)}
                          </div>
                          <div>
                            <p className="font-semibold leading-tight">
                              {user.first_name || user.last_name
                                ? `${user.first_name || ''} ${user.last_name || ''}`.trim()
                                : user.username}
                            </p>
                            <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                              @{user.username}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Contact */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Mail className="w-3.5 h-3.5 flex-shrink-0" />
                          <span className="truncate max-w-[180px]">{user.email}</span>
                        </div>
                      </td>

                      {/* Roles */}
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          {roles.length === 0 ? (
                            <span className="text-[10px] text-muted-foreground italic">
                              No roles
                            </span>
                          ) : (
                            roles.slice(0, 2).map((role) => (
                              <span
                                key={role.uuid}
                                className={cn(
                                  'px-1.5 py-0.5 text-[9px] font-bold uppercase rounded border',
                                  ROLE_TYPE_COLORS[role.role_type] || ROLE_TYPE_COLORS.custom,
                                )}
                              >
                                {role.name}
                              </span>
                            ))
                          )}
                          {roles.length > 2 && (
                            <span className="px-1.5 py-0.5 text-[9px] font-bold rounded border bg-muted text-muted-foreground border-border">
                              +{roles.length - 2}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-5 py-3.5">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-widest border',
                            STATUS_COLORS[status] || STATUS_COLORS.inactive,
                          )}
                        >
                          {status}
                        </span>
                      </td>

                      {/* Type */}
                      <td className="px-5 py-3.5">
                        <span className="text-[10px] font-bold text-muted-foreground uppercase bg-muted/40 px-2 py-0.5 rounded-lg">
                          {user.account_type || 'external'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isSystem && canUpdateUser && (
                            <button
                              onClick={() => setEditingUser(user)}
                              title="Edit user"
                              className="p-1.5 rounded-lg border border-border/40 text-muted-foreground hover:bg-muted hover:text-foreground transition-all"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {!isSystem && canDeleteUser && (
                            <button
                              onClick={() => setDeletingUser(user)}
                              title="Delete user"
                              className="p-1.5 rounded-lg border border-destructive/20 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-all"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                          <ActionsDropdown
                            user={user}
                            canUpdate={canUpdateUser}
                            canDelete={canDeleteUser}
                            onEdit={() => setEditingUser(user)}
                            onDelete={() => setDeletingUser(user)}
                            onManageRoles={() => setManagingRolesUser(user)}
                            onActivate={() => activateMutation.mutate(user.uuid)}
                            onDeactivate={() => deactivateMutation.mutate(user.uuid)}
                            onLock={() => lockMutation.mutate(user.uuid)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
      </div>

      {!isLoading && !error && (
        <p className="text-xs text-muted-foreground">
          Showing {filteredUsers.length} of {users.length} users
        </p>
      )}

      {/* Modals */}
      <InviteUserModal
        open={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ['users'] })}
      />

      <EditUserModal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        user={editingUser}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ['users'] })}
      />

      <ManageRolesModal
        open={Boolean(managingRolesUser)}
        onClose={() => setManagingRolesUser(null)}
        user={managingRolesUser}
      />

      <ConfirmActionModal
        open={Boolean(deletingUser)}
        onClose={() => setDeletingUser(null)}
        onConfirm={() => {
          if (!deletingUser) return;
          deleteMutation.mutate(deletingUser.uuid);
        }}
        pending={deleteMutation.isPending}
        title="Delete this user?"
        description={
          deletingUser
            ? `Are you sure you want to permanently delete "${deletingUser.first_name || deletingUser.username}"? This will also revoke all their role assignments.`
            : 'Are you sure you want to delete this user?'
        }
        confirmLabel="Delete User"
        variant="destructive"
      />
    </div>
  );
}
