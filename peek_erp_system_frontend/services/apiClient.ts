import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { API_ROUTES } from '../constants/routes';
import { useAuthStore } from '../store/authStore';
import { getRefreshToken, leaveLoginNotice, renewSession, SessionEnded, subscriptionEndedMessage } from './session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

/** The grace period is over: nobody of the business can work any more. */
function signOutBlocked(message: string) {
  leaveLoginNotice(message);
  useAuthStore.getState().logout();
  if (window.location.pathname !== '/login') window.location.href = '/login';
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

/**
 * 🛰️ Request Interceptor: Auth Context
 */
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    // 🧠 Securely retrieve from memory store
    const { accessToken } = useAuthStore.getState();
    
    // 🏢 Retrieve tenant context from storage.
    // active_business_id is synced to localStorage by business.store's onRehydrateStorage
    // callback on every page load, so it is always available before API calls fire.
    const businessId = typeof window !== 'undefined' ? localStorage.getItem('active_business_id') : null;
    const branchId = typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;

    if (accessToken && config.headers) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }

    if (businessId && config.headers) {
      config.headers['x-business-id'] = businessId;
    }
    
    if (branchId && config.headers) {
      config.headers['x-branch-id'] = branchId;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

/**
 * 🛡️ Response Interceptor: Autonomous Token Recovery & Retries
 */
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
    const errorData = error.response?.data as any;
    
    // 🔍 Detect standard invalid token rejection
    const isInvalidToken = errorData?.error?.code === 'INVALID_TOKEN' || error.response?.status === 401;

    // A 401 from the login means wrong details, not an expired session: nothing to renew
    const isLogin = [API_ROUTES.AUTH.LOGIN, API_ROUTES.AUTH.TWO_FA_LOGIN].includes(originalRequest?.url ?? '');

    const ended = isLogin ? null : subscriptionEndedMessage(errorData);
    if (ended) {
      signOutBlocked(ended);
      return Promise.reject(error);
    }

    if (isInvalidToken && !isLogin && !originalRequest._retry) {
      originalRequest._retry = true;
      try {
        const token = await renewSession(useAuthStore.getState().accessToken);
        useAuthStore.getState().hydrateSession(token);
        if (originalRequest.headers) originalRequest.headers.Authorization = `Bearer ${token}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        // No connection or a server problem: the login itself may still be good
        if (!(refreshError instanceof SessionEnded)) return Promise.reject(error);

        if (refreshError.subscriptionEnded) {
          signOutBlocked(refreshError.message);
          return Promise.reject(error);
        }

        const hadLogin = Boolean(getRefreshToken());
        useAuthStore.getState().logout();
        if (hadLogin) window.location.href = '/login?session_expired=true';
        return Promise.reject(error);
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient;
