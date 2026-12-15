export type NotificationPriority = 'INFO' | 'WARNING' | 'HIGH' | 'CRITICAL';
export type NotificationContextType =
  | 'ORDER'
  | 'INVENTORY'
  | 'FINANCE'
  | 'USER'
  | 'SYSTEM'
  | 'PUSH'
  | string;

export interface Notification {
  id: string;
  uuid: string;
  userId: string;
  /** Delivery channel */
  type: 'PUSH' | 'EMAIL' | 'SMS';
  /** Business domain category (used for icon/colour) */
  contextType?: NotificationContextType;
  /** Alert severity */
  priority?: NotificationPriority;
  title: string;
  body: string;
  channel: string;
  isRead: boolean;
  readAt?: string;
  referenceId?: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface NotificationEvent {
  id: string;
  name: string;
  description: string;
  channels: string[];
  roles: string[];
  isActive: boolean;
  createdAt: string;
}
