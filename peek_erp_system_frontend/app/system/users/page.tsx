'use client';

import React, { useState, useEffect } from 'react';
import { 
  Users, 
  UserPlus, 
  Search, 
  Mail, 
  Shield, 
  MoreVertical, 
  Activity,
  X,
  Clock,
  Eye,
  AlertCircle
} from 'lucide-react';
import { userService } from '@/services/user.service';
import { AuthUser } from '@/types/auth.types';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';
import { rbacService } from '@/services/rbac.service';

type UserAccessProfile = {
  roles: any[];
  permissions: string[];
};

/**
 * 👥 User Management Page
 * Standardized interface for managing staff, admins, and roles.
 */
export default function UserManagementPage() {
  const { can, canAny, user: currentUser } = useAuth();
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState<AuthUser | null>(null);
  const [selectedAccess, setSelectedAccess] = useState<UserAccessProfile | null>(null);
  const [isAccessLoading, setIsAccessLoading] = useState(false);

  const canViewUsers = canAny([
    'user:user:list',
    'user:user:read',
    'user_role:user_role:read',
  ]);

  const canInspectUserAccess = can('user_role:user_role:read');
  const canCreateUser = can('user:user:create');

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    setIsLoading(true);
    try {
      const data = await userService.getUsers();
      setUsers(data);
    } catch (error) {
      toast.error('Failed to load users.');
    } finally {
      setIsLoading(false);
    }
  };

  const getDisplayFirstName = (user: AuthUser) => user.first_name || user.firstName || '';
  const getDisplayLastName = (user: AuthUser) => user.last_name || user.lastName || '';
  const getCreatedAt = (user: AuthUser) => {
    const legacy = user as AuthUser & { createdAt?: string };
    return user.created_at || legacy.createdAt || new Date().toISOString();
  };

  const filteredUsers = users.filter((u) => {
    const fullName = `${getDisplayFirstName(u)} ${getDisplayLastName(u)}`.trim().toLowerCase();
    return (
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      fullName.includes(searchQuery.toLowerCase())
    );
  });

  const openAccessInspector = async (user: AuthUser) => {
    if (!canInspectUserAccess) {
      toast.error('You do not have permission to view user access details.');
      return;
    }

    setSelectedUser(user);
    setIsAccessLoading(true);

    try {
      const uuid = user.uuid || user.id;
      if (!uuid) {
        throw new Error('User uuid is missing');
      }
      const profile = await rbacService.getUserAccessProfile(uuid);
      setSelectedAccess(profile);
    } catch (error: any) {
      setSelectedAccess(null);
      toast.error(error?.response?.data?.message || 'Failed to load user permissions.');
    } finally {
      setIsAccessLoading(false);
    }
  };

  // 🛡️ Guard: Needs user read/list scope
  if (!canViewUsers) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center">
          <AlertCircle className="w-8 h-8 text-destructive" />
        </div>
        <h2 className="text-xl font-bold">Unauthorized Access</h2>
        <p className="text-muted-foreground max-w-sm">
          You do not have the required permissions to manage users in this business context.
        </p>
      </div>
    );
  }

  const permissionModules = (selectedAccess?.permissions || []).reduce<Record<string, string[]>>((acc, code) => {
    const [module = 'OTHER'] = code.split(':');
    if (!acc[module]) acc[module] = [];
    acc[module].push(code);
    return acc;
  }, {});

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* 🔝 Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">User Management</h1>
          <p className="text-muted-foreground">Manage roles, permissions, and system access for your staff.</p>
        </div>
        <div className="flex items-center gap-3">
          {canCreateUser && (
            <button
              onClick={() => toast.info('Open user creation flow from the users form endpoint.')}
              className="inline-flex items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/20 hover:bg-primary/90 transition-all active:scale-[0.98]"
            >
              <UserPlus className="w-4 h-4 mr-2" />
              Add User
            </button>
          )}
        </div>
      </div>

      {/* 📊 Stats Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Users} label="Total Users" value={users.length} color="text-blue-500" />
        <StatCard
          icon={Activity}
          label="Active Users"
          value={users.filter((u) => String(u.status).toUpperCase() === 'ACTIVE').length}
          color="text-green-500"
        />
        <StatCard
          icon={Shield}
          label="Admins"
          value={users.filter((u) => u.roles?.includes('ADMIN') || u.roles?.includes('SUPER_ADMIN')).length}
          color="text-purple-500"
        />
        <StatCard
          icon={Clock}
          label="Inactive Users"
          value={users.filter((u) => String(u.status).toUpperCase() !== 'ACTIVE').length}
          color="text-amber-500"
        />
      </div>

      {/* 🔍 Filter Controls */}
      <div className="flex items-center gap-4">
        <div className="relative flex-1 group">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
          <input
            type="text"
            placeholder="Search by name, email or role..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-card/40 border border-border/50 rounded-xl py-3 px-10 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:bg-card transition-all"
          />
        </div>
      </div>

      {/* 📋 User Table / List */}
      <div className="bg-card/40 backdrop-blur-sm border border-border/50 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border/50 bg-muted/20">
                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-muted-foreground">User</th>
                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-muted-foreground">Status/Role</th>
                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-muted-foreground">Joined</th>
                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-muted-foreground text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={4} className="px-6 py-4 animate-pulse">
                      <div className="h-12 bg-muted/40 rounded-xl" />
                    </td>
                  </tr>
                ))
              ) : filteredUsers.length > 0 ? (
                filteredUsers.map((u) => (
                  <tr key={u.id} className="group hover:bg-muted/10 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-bold">
                          {getDisplayFirstName(u)?.[0] || 'U'}
                        </div>
                        <div>
                          <div className="font-bold flex items-center gap-2">
                             {getDisplayFirstName(u)} {getDisplayLastName(u)}
                             {u.id === currentUser?.id && <span className="text-[10px] bg-primary/20 text-primary px-1.5 py-0.5 rounded-md">YOU</span>}
                          </div>
                          <div className="text-sm text-muted-foreground flex items-center gap-1.5">
                            <Mail className="w-3 h-3" />
                            {u.email}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                       <div className="space-y-1.5">
                          <div className="flex items-center gap-2">
                            <span className={cn(
                              "w-2 h-2 rounded-full",
                              u.status === 'ACTIVE' ? "bg-green-500" : "bg-zinc-400"
                            )} />
                            <span className="text-sm font-medium">{u.status}</span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                             {u.roles?.map(role => (
                                <span key={role} className="text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                                   {role}
                                </span>
                             ))}
                          </div>
                       </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-muted-foreground whitespace-nowrap">
                       {new Date(getCreatedAt(u)).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {canInspectUserAccess && (
                          <button
                            onClick={() => openAccessInspector(u)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 px-2.5 py-1.5 text-xs font-semibold hover:bg-muted/50 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View Access
                          </button>
                        )}
                        <button className="w-8 h-8 rounded-lg hover:bg-muted inline-flex items-center justify-center transition-colors">
                           <MoreVertical className="w-4 h-4 text-muted-foreground" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                   <td colSpan={4} className="px-6 py-12 text-center text-muted-foreground">
                      No users found matching your criteria.
                   </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 🔐 Permission Inspector */}
      {selectedUser && (
        <div className="bg-card/40 backdrop-blur-sm border border-border/50 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-border/50 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Access Inspector</h2>
              <p className="text-sm text-muted-foreground">
                Effective permissions for {getDisplayFirstName(selectedUser)} {getDisplayLastName(selectedUser)} ({selectedUser.email})
              </p>
            </div>
            <button
              onClick={() => {
                setSelectedUser(null);
                setSelectedAccess(null);
              }}
              className="w-8 h-8 rounded-lg hover:bg-muted inline-flex items-center justify-center"
              aria-label="Close access inspector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-5">
            {isAccessLoading ? (
              <div className="animate-pulse space-y-3">
                <div className="h-8 bg-muted/50 rounded-lg" />
                <div className="h-20 bg-muted/50 rounded-lg" />
                <div className="h-32 bg-muted/50 rounded-lg" />
              </div>
            ) : selectedAccess ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <MiniStat label="Assigned Roles" value={selectedAccess.roles.length} />
                  <MiniStat label="Effective Permissions" value={selectedAccess.permissions.length} />
                  <MiniStat label="Permission Modules" value={Object.keys(permissionModules).length} />
                </div>

                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-2">Roles</h3>
                  <div className="flex flex-wrap gap-2">
                    {(selectedAccess.roles || []).map((assignment: any) => (
                      <span
                        key={assignment.uuid}
                        className="text-xs font-semibold uppercase tracking-wide px-2 py-1 rounded bg-primary/10 text-primary border border-primary/20"
                      >
                        {assignment?.role?.name || assignment?.role?.role_code || 'Unknown Role'}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Permissions By Module</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {Object.entries(permissionModules)
                      .sort(([a], [b]) => a.localeCompare(b))
                      .map(([module, codes]) => (
                        <div key={module} className="rounded-xl border border-border/50 bg-background/40 p-3">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold tracking-wider uppercase">{module}</span>
                            <span className="text-xs text-muted-foreground">{codes.length}</span>
                          </div>
                          <div className="max-h-36 overflow-auto space-y-1.5 pr-1">
                            {codes.map((code) => (
                              <div key={code} className="text-xs font-mono rounded bg-muted/50 px-2 py-1">
                                {code}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">No access data available.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border/50 bg-background/30 px-4 py-3">
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="text-xl font-bold mt-1">{value}</div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }: any) {
  return (
    <div className="bg-card/40 border border-border/50 rounded-2xl p-6 relative overflow-hidden group hover:border-primary/30 transition-all">
      <div className="relative z-10 flex items-center gap-4">
        <div className={cn("p-2.5 rounded-xl bg-muted group-hover:scale-110 transition-transform", color)}>
          <Icon className="w-5 h-5" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <h3 className="text-2xl font-bold">{value}</h3>
        </div>
      </div>
      <div className={cn("absolute -bottom-4 -right-4 w-16 h-16 opacity-[0.03] blur-xl", color)} style={{ backgroundColor: 'currentColor' }} />
    </div>
  );
}
