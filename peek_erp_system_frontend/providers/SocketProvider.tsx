'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuthStore } from '@/store/authStore';
import { toast } from 'sonner';

interface SocketContextData {
  socket: Socket | null;
  isConnected: boolean;
}

const SocketContext = createContext<SocketContextData>({
  socket: null,
  isConnected: false,
});

export const useSocket = () => useContext(SocketContext);

export const SocketProvider = ({ children }: { children: React.ReactNode }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const { accessToken, isAuthenticated } = useAuthStore();

  useEffect(() => {
    // Only connect if user is authenticated and we have a token
    if (!isAuthenticated || !accessToken) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
        setIsConnected(false);
      }
      return;
    }

    const WS_URL = process.env.NEXT_PUBLIC_NOTIFICATION_WS_URL || 'http://localhost:8000';
    let warnedOffline = false;

    const socketInstance = io(WS_URL, {
      auth: { token: accessToken },
      // Use default transport chain: polling → websocket upgrade
      // This is more compatible than forcing websocket-only
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 15000,
      randomizationFactor: 0.5,
      timeout: 5000,
    });

    socketInstance.on('connect', () => {
      console.log('[Socket] ✅ Connected to Notification Server', socketInstance.id);
      warnedOffline = false;
      setIsConnected(true);
    });

    socketInstance.on('disconnect', () => {
      console.log('[Socket] Disconnected from Notification Server');
      setIsConnected(false);
    });

    socketInstance.on('connect_error', (err) => {
      setIsConnected(false);
      if (!warnedOffline) {
        warnedOffline = true;
        console.warn('[Socket] ⚠️ Notification service unreachable. Retrying in background...', err?.message || err);
      }
    });

    setSocket(socketInstance);

    return () => {
      socketInstance.disconnect();
    };
  }, [accessToken, isAuthenticated]);

  return (
    <SocketContext.Provider value={{ socket, isConnected }}>
      {children}
    </SocketContext.Provider>
  );
};
