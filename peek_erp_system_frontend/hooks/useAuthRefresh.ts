'use client';

import { useEffect, useRef } from 'react';
import { useAuthStore } from '../store/authStore';
import { authService } from '../services/auth.service';
import { decodeJwt } from '../utils/token';

/**
 * 🔄 Hook for Proactive Token Refreshing
 * Automatically refreshes the session at the 80% mark of token life.
 */
export const useAuthRefresh = () => {
  const { accessToken, setAuth, logout } = useAuthStore();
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

    console.log(`[Auth] Proactive refresh scheduled in ${Math.round(delayMs / 1000)}s`);

    if (refreshTimeoutRef.current) {
      clearTimeout(refreshTimeoutRef.current);
    }

    refreshTimeoutRef.current = setTimeout(async () => {
      try {
        const refreshToken = localStorage.getItem('refresh_token');
        if (!refreshToken) throw new Error('No refresh token');
        
        console.log('[Auth] Triggering proactive refresh...');
        const response = await authService.refreshToken(refreshToken);
        setAuth(response);
      } catch (error) {
        console.error('[Auth] Proactive refresh failed:', error);
        logout();
      }
    }, delayMs);

    return () => {
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
      }
    };
  }, [accessToken, setAuth, logout]);
};
