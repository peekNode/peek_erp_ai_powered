'use client';

import { useAuthStore } from '../store/authStore';
import { authService } from '../services/auth.service';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  canAccessRoute,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
} from '../utils/permissions';

/**
 * 🔒 Unified hook for authentication actions
 */
export const useAuth = () => {
  const router = useRouter();
  const { 
    user, 
    isAuthenticated, 
    isHydrated,
    accessToken, 
    setAuth,
    updateUser,
    logout: storeLogout 
  } = useAuthStore();

  const login = async (credentials: { email: string; password: string; remember?: boolean }) => {
    try {
      // Step 1: Get tokens
      const response = await authService.login(credentials);
      setAuth(response);

      // Step 2: Fetch full user profile (roles, permissions, name, etc.)
      try {
        const fullUser = await authService.me();
        try {
          const permissions = await authService.mePermissions();
          updateUser({ ...fullUser, permissions });
        } catch {
          updateUser(fullUser);
        }
      } catch (meError) {
        console.warn('[Auth] Could not fetch full user profile after login:', meError);
        // Non-fatal — JWT decode fallback is still set in setAuth
      }

      toast.success('Login successful! Welcome back.');
      router.push('/');
    } catch (error: unknown) {
      const message =
        (error as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Login failed. Please check your credentials.';
      toast.error(message);
      throw error;
    }
  };

  const logout = async () => {
    try {
      await authService.logout();
    } catch (error) {
      console.error('Logout failed:', error);
    } finally {
      storeLogout();
      router.push('/login');
      toast.info('You have been logged out.');
    }
  };

  const context = {
    role: user?.roles?.[0],
    roles: user?.roles,
    businessId: typeof window !== 'undefined' ? localStorage.getItem('active_business_id') : null,
    branchId: typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null,
  };

  const can = (permission: string) => hasPermission(user?.permissions, permission, context);
  const canAny = (permissions: string[]) => hasAnyPermission(user?.permissions, permissions, context);
  const canAll = (permissions: string[]) => hasAllPermissions(user?.permissions, permissions, context);
  const canRoute = (pathname: string) => canAccessRoute(pathname, user?.permissions, context);

  const is = (role: string) => {
    if (!user?.roles) return false;
    return user.roles.some(r => r.toUpperCase() === role.toUpperCase());
  };

  const isSuperAdmin = is('SUPER_ADMIN') || is('SYSTEM');
  const isAdmin = is('ADMIN');
  const isOwner = is('OWNER');
  const isBranchManager = is('BRANCH_MANAGER');

  return {
    user,
    isAuthenticated,
    isHydrated,
    accessToken,
    login,
    logout,
    can,
    canAny,
    canAll,
    canRoute,
    is,
    isAdmin,
    isSuperAdmin,
    isSystem: is('SYSTEM'),
    isOwner,
    isBranchManager,
  };
};
