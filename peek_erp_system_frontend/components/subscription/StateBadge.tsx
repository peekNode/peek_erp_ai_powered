import { cn } from '@/utils/cn';
import type { AccessState } from '@/services/subscription.service';
import { STATE } from './subscription.utils';

export function StateBadge({ state }: { state: AccessState }) {
  return (
    <span className={cn('inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium', STATE[state].badge)}>
      {STATE[state].label}
    </span>
  );
}
