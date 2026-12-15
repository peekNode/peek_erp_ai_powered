import { cn } from '@/utils/cn';

type StatusType =
  | 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'PENDING'
  | 'COMPLETED' | 'CANCELLED' | 'REFUNDED'
  | 'PAID' | 'UNPAID' | 'PARTIAL'
  | 'ORDERED' | 'RECEIVED'
  | 'TRIALING' | 'PAST_DUE' | 'EXPIRED'
  | 'DRAFT' | 'OPEN' | 'CLOSED'
  | string;

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: 'status-active',
  TRIALING: 'status-active',
  COMPLETED: 'status-completed',
  PAID: 'status-paid',
  RECEIVED: 'status-completed',
  INACTIVE: 'status-inactive',
  DRAFT: 'status-inactive',
  PENDING: 'status-pending',
  ORDERED: 'status-pending',
  PARTIAL: 'status-partial',
  PAST_DUE: 'status-pending',
  SUSPENDED: 'status-suspended',
  CANCELLED: 'status-cancelled',
  UNPAID: 'status-unpaid',
  REFUNDED: 'status-suspended',
  EXPIRED: 'status-suspended',
};

interface StatusBadgeProps {
  status: StatusType;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const style = STATUS_STYLES[status] || 'status-inactive';
  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest border',
        style,
        className
      )}
    >
      {status}
    </span>
  );
}
