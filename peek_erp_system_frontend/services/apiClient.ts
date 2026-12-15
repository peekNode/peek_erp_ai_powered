import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { API_ROUTES } from '../constants/routes';
import { useAuthStore } from '../store/authStore';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

// 🔄 Locking mechanism for multiple simultaneous failed requests
let isRefreshing = false;
let failedQueue: any[] = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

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

    if (isInvalidToken && !isLogin && !originalRequest._retry) {
      // 🧊 If already refreshing, queue this request
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            if (originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${token}`;
            }
            return apiClient(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = typeof window !== 'undefined' ? localStorage.getItem('refresh_token') : null;
      
      if (!refreshToken) {
        isRefreshing = false;
        useAuthStore.getState().logout();
        return Promise.reject(error);
      }

      try {
        // 🔄 Request new token pair (use direct axios to avoid loop)
        const refreshResponse = await axios.post(`${API_BASE_URL}${API_ROUTES.AUTH.REFRESH}`, {
          refresh_token: refreshToken
        });

        const newAuthResponse = refreshResponse.data.data;
        
        // 🧠 Update global state & cookies
        useAuthStore.getState().setAuth(newAuthResponse);
        
        // 🚀 Resolve queued requests
        processQueue(null, newAuthResponse.access_token);
        
        // 🔁 Retry original request
        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${newAuthResponse.access_token}`;
        }
        
        isRefreshing = false;
        return apiClient(originalRequest);
      } catch (refreshError) {
        // 🚪 Recovery failed - Force terminal logout
        processQueue(refreshError, null);
        useAuthStore.getState().logout();
        isRefreshing = false;
        
        if (typeof window !== 'undefined') {
          window.location.href = '/login?session_expired=true';
        }
        
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient;
