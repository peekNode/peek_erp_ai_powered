import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import { Notification } from '@/types/notification.types';
import { ApiResponse } from '@/types/api.types';

const mapNotification = (raw: any): Notification => {
  const uuid = raw?.uuid || raw?.id || raw?.notification_id;
  const meta  = raw?.metadata || raw?.data || {};
  return {
    id:          raw?.id || uuid,
    uuid,
    userId:      raw?.userId || raw?.user_id,
    type:        raw?.type || 'PUSH',
    contextType: raw?.contextType || meta?.contextType || raw?.type,
    priority:    raw?.priority    || meta?.priority,
    title:       raw?.title || '',
    body:        raw?.body || raw?.message || '',
    channel:     raw?.channel || 'push',
    isRead:      raw?.isRead ?? raw?.status === 'read',
    readAt:      raw?.readAt || raw?.read_at,
    referenceId: raw?.referenceId || raw?.notification_id,
    metadata:    meta,
    createdAt:   raw?.createdAt || raw?.created_at,
  };
};

export const notificationService = {
  async getMyNotifications(params?: { isRead?: boolean; page?: number; limit?: number }): Promise<Notification[]> {
    const response = await apiClient.get<ApiResponse<Notification[]>>(API_ROUTES.NOTIFICATIONS.MY, { params });
    const notifications = Array.isArray(response.data.data) ? response.data.data : [];
    return notifications.map(mapNotification);
  },

  async markAsRead(id: string): Promise<void> {
    await apiClient.patch(API_ROUTES.NOTIFICATIONS.READ_ONE(id));
  },

  async markAllAsRead(): Promise<void> {
    await apiClient.patch(API_ROUTES.NOTIFICATIONS.READ_ALL);
  },

  async getUnreadCount(): Promise<number> {
    try {
      const response = await apiClient.get<ApiResponse<Notification[]>>(API_ROUTES.NOTIFICATIONS.MY, {
        params: { isRead: false, limit: 1 },
      });
      // NOTE: Backend should return a count; for now derive from list length
      const all = await apiClient.get<ApiResponse<Notification[]>>(API_ROUTES.NOTIFICATIONS.MY, {
        params: { isRead: false },
      });
      return all.data.data?.length || 0;
    } catch {
      return 0;
    }
  },
};
