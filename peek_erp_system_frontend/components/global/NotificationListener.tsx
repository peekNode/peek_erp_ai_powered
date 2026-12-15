'use client';

import { useNotifications } from '@/hooks/useNotifications';

/**
 * Headless component that mounts the global notification listeners.
 * Places this inside your Providers tree after SocketProvider.
 */
export function NotificationListener() {
  // Initialize and keep hook alive globally
  useNotifications(true);
  
  return null;
}
