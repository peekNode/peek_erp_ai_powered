'use client';

import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationService } from '@/services/notification.service';
import { useSocket } from '@/providers/SocketProvider';
import { useNotificationStore } from '@/store/notification.store';
import { toast } from 'sonner';
import { Notification } from '@/types/notification.types';

const PRIORITY_TOAST: Record<string, 'info' | 'warning' | 'error'> = {
  INFO:     'info',
  WARNING:  'warning',
  HIGH:     'warning',
  CRITICAL: 'error',
};

export const useNotifications = (enabled = true) => {
  const queryClient    = useQueryClient();
  const { socket, isConnected } = useSocket();
  const { addRealTimeNotification } = useNotificationStore();

  // 1. Fetch persistent history from API
  const query = useQuery({
    queryKey: ['notifications', 'my'],
    queryFn:  () => notificationService.getMyNotifications(),
    enabled:  enabled,
    staleTime: 2 * 60 * 1000, // 2 minutes
  });

  // 2. Subscribe to real-time Socket.io events
  useEffect(() => {
    if (!socket) return;

    const handleNewNotification = (data: any) => {
      // Build a lightweight Notification object from the socket payload
      const notif: Notification = {
        id:          data.uuid || `rt-${Date.now()}`,
        uuid:        data.uuid || `rt-${Date.now()}`,
        userId:      '',
        type:        data.type || 'PUSH',
        contextType: data.contextType || data.metadata?.contextType,
        priority:    data.priority    || data.metadata?.priority || 'INFO',
        title:       data.title    || 'New Notification',
        body:        data.body     || data.message || '',
        channel:     'push',
        isRead:      false,
        metadata:    data.metadata || data,
        createdAt:   data.createdAt || new Date().toISOString(),
      };

      // Inject into Zustand store immediately (badge count + dropdown list)
      addRealTimeNotification(notif);

      // Invalidate the persistent query so the full page stays in sync
      queryClient.invalidateQueries({ queryKey: ['notifications'] });

      // Show a toast with colour-coding by priority
      const toastFn = PRIORITY_TOAST[notif.priority || 'INFO'] || 'info';
      toast[toastFn](notif.title, {
        description: notif.body,
        duration: notif.priority === 'CRITICAL' ? 10_000 : 5_000,
      });
    };

    // Backend emits 'notification:new'; also keep legacy aliases for compatibility
    socket.on('notification:new',  handleNewNotification);
    socket.on('notification:push', handleNewNotification);
    socket.on('notification:sync', handleNewNotification);

    return () => {
      socket.off('notification:new',  handleNewNotification);
      socket.off('notification:push', handleNewNotification);
      socket.off('notification:sync', handleNewNotification);
    };
  }, [socket, queryClient, addRealTimeNotification]);

  return {
    ...query,
    isConnected,
  };
};

