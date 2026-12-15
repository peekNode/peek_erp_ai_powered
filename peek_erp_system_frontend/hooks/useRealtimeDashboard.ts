'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSocket } from '@/providers/SocketProvider';
import { useBusinessStore } from '@/store/business.store';

export const useRealtimeDashboard = () => {
  const queryClient = useQueryClient();
  const { socket, isConnected } = useSocket();
  const { activeBusiness, activeBranch } = useBusinessStore();
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  useEffect(() => {
    if (!socket || !isConnected) return;

    // The event only describes one branch-day, while the screens show whole periods,
    // so ask the API again instead of merging it into the cached figures.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setLastUpdated(new Date());
        queryClient.invalidateQueries({ queryKey: ['analytics'] });
      }, 500);
    };

    socket.on('dashboard:metrics', refresh);
    socket.on('analytics:update', refresh);

    // Cleanup when leaving dashboard
    return () => {
      clearTimeout(timer);
      socket.off('dashboard:metrics', refresh);
      socket.off('analytics:update', refresh);
    };
  }, [socket, isConnected, queryClient, activeBusiness?.uuid, activeBranch?.uuid]);

  return { lastUpdated };
};
