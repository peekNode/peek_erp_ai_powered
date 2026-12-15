import { create } from 'zustand';
import { Notification } from '@/types/notification.types';
import { notificationService } from '@/services/notification.service';

interface NotificationState {
  notifications: Notification[];
  unreadCount: number;
  isLoading: boolean;
  /** Inject a real-time notification from a Socket.io event immediately into the store */
  addRealTimeNotification: (notif: Notification) => void;
  fetchNotifications: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

export const useNotificationStore = create<NotificationState>()((set, get) => ({
  notifications: [],
  unreadCount: 0,
  isLoading: false,

  addRealTimeNotification: (notif: Notification) => {
    set((state) => {
      // Deduplicate: skip if we already have this uuid
      const exists = state.notifications.some((n) => n.uuid === notif.uuid && notif.uuid);
      if (exists) return state;
      return {
        notifications: [notif, ...state.notifications].slice(0, 100), // cap at 100
        unreadCount: state.unreadCount + 1,
      };
    });
  },

  fetchNotifications: async () => {
    set({ isLoading: true });
    try {
      const notifications = await notificationService.getMyNotifications();
      const unreadCount = notifications.filter((n) => !n.isRead).length;
      set({ notifications, unreadCount, isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },

  markAsRead: async (id: string) => {
    try {
      await notificationService.markAsRead(id);
    } catch {
      // Optimistic update — proceed even if API call fails
    }
    set((state) => ({
      notifications: state.notifications.map((n) =>
        n.id === id || n.uuid === id
          ? { ...n, isRead: true, readAt: new Date().toISOString() }
          : n,
      ),
      unreadCount: Math.max(0, state.unreadCount - 1),
    }));
  },

  markAllAsRead: async () => {
    try {
      await notificationService.markAllAsRead();
    } catch {
      // Optimistic update
    }
    set((state) => ({
      notifications: state.notifications.map((n) => ({
        ...n,
        isRead: true,
        readAt: new Date().toISOString(),
      })),
      unreadCount: 0,
    }));
  },
}));
