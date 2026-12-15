'use client';

import { useEffect } from 'react';
import { useSocket } from '@/providers/SocketProvider';
import { rbacService } from '@/services/rbac.service';
import { useAuthStore } from '@/store/authStore';
import { toast } from 'sonner';

export function PermissionSyncListener() {
  const { socket, isConnected } = useSocket();
  const { isAuthenticated, updateUser } = useAuthStore();

  useEffect(() => {
    if (!socket || !isConnected || !isAuthenticated) return;

    const refreshMyPermissions = async () => {
      try {
        const permissions = await rbacService.getMyPermissions();
        updateUser({ permissions });
      } catch (error) {
        console.warn('[RBAC] Permission sync failed:', error);
      }
    };

    const onPermissionChanged = () => {
      refreshMyPermissions();
      toast.info('Access rules updated. Permissions were reloaded.');
    };

    socket.on('rbac:permission-updated', onPermissionChanged);
    socket.on('rbac:role-updated', onPermissionChanged);
    socket.on('rbac:assignment-updated', onPermissionChanged);

    return () => {
      socket.off('rbac:permission-updated', onPermissionChanged);
      socket.off('rbac:role-updated', onPermissionChanged);
      socket.off('rbac:assignment-updated', onPermissionChanged);
    };
  }, [socket, isConnected, isAuthenticated, updateUser]);

  return null;
}
