'use client';

import { useEffect, useRef } from 'react';
import { useAuthStore } from '../store/authStore';
import { renewSession, SessionEnded } from '../services/session';
import { decodeJwt } from '../utils/token';

/**
 * 🔄 Hook for Proactive Token Refreshing
 * Automatically refreshes the session at the 80% mark of token life.
 */
export const useAuthRefresh = () => {
  const { accessToken, hydrateSession, logout } = useAuthStore();
  const refreshTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!accessToken) {
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
      }
      return;
    }

    const decoded = decodeJwt(accessToken);
    if (!decoded) return;

    const currentTime = Math.floor(Date.now() / 1000);
    const totalDuration = decoded.exp - decoded.iat;
    const timeRemaining = decoded.exp - currentTime;
    
    // 🎯 Hit the 80% mark of total life
    // e.g. if 15m duration, refresh after 12m
    const refreshThreshold = totalDuration * 0.2; // 20% remaining
    const delaySeconds = timeRemaining - refreshThreshold;
    const delayMs = Math.max(delaySeconds * 1000, 0);

    if (refreshTimeoutRef.current) {
      clearTimeout(refreshTimeoutRef.current);
    }

    const run = async () => {
      try {
        hydrateSession(await renewSession(accessToken));
      } catch (error) {
        if (error instanceof SessionEnded) logout();
        // No connection: try again, the login itself is still good
        else refreshTimeoutRef.current = setTimeout(run, 30_000);
      }
    };
    refreshTimeoutRef.current = setTimeout(run, delayMs);

    return () => {
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
      }
    };
  }, [accessToken, hydrateSession, logout]);
};
