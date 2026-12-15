import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import { AuthResponse, AuthUser } from '@/types/auth.types';
import { ApiResponse } from '@/types/api.types';
import { normalizePermissionList, toPermissionKey } from '@/utils/permissionKey';

/**
 * Maps the snake_case /auth/me response to the camelCase AuthUser type
 */
function mapMeToAuthUser(data: any): AuthUser {
  // Built-in roles come from role_type (names are editable); a custom role keeps its name
  // but may never masquerade as a built-in one (e.g. a custom role called "Super Admin").
  const BUILT_IN = ['SYSTEM', 'SUPER_ADMIN', 'ADMIN', 'OWNER', 'BRANCH_MANAGER'];
  const roles: string[] = (data.userRoles || [])
    .filter((ur: any) => ur.is_active && !ur.is_deleted)
    .map((ur: any) => {
      const type = String(ur.role?.role_type || '').toUpperCase();
      if (type && type !== 'CUSTOM') return type;
      const name = ur.role?.name?.toUpperCase().replace(/ /g, '_') || '';
      return BUILT_IN.includes(name) ? `CUSTOM_${name}` : name;
    })
    .filter(Boolean);

  const permissions: string[] = (data.userRoles || [])
    .flatMap((ur: any) => ur.role?.permissions || [])
    .map((p: any) => toPermissionKey(p))
    .filter(Boolean);

  return {
    id: data.uuid,
    uuid: data.uuid,
    username: data.username,
    email: data.email,
    firstName: data.first_name || '',
    lastName: data.last_name || '',
    first_name: data.first_name || '',
    last_name: data.last_name || '',
    phone: data.phone ?? null,
    status: (data.status === 'active' ? 'ACTIVE' : data.status?.toUpperCase()) as 'ACTIVE' | 'INACTIVE' | 'SUSPENDED',
    roles,
    permissions: normalizePermissionList(permissions),
    userRoles: data.userRoles,
    avatarUrl: data.avatar_url,
    lastLogin: data.security?.last_login_at,
    lastLogoutAt: data.security?.last_logout_at ?? null,
    lastPasswordChangedAt: data.security?.last_password_changed_at ?? null,
    twoFactorEnabled: data.security?.two_factor_enabled ?? false,
    passwordChangeRequired: data.security?.password_change_required ?? false,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
    created_at: data.created_at,
    updated_at: data.updated_at,
  };
}

export const authService = {
  async login(credentials: { email: string; password: string }): Promise<AuthResponse> {
    const response = await apiClient.post<ApiResponse<AuthResponse>>(API_ROUTES.AUTH.LOGIN, credentials);
    return response.data.data;
  },

  async me(): Promise<AuthUser> {
    const response = await apiClient.get<ApiResponse<any>>(API_ROUTES.AUTH.ME);
    return mapMeToAuthUser(response.data.data);
  },

  async mePermissions(): Promise<string[]> {
    const response = await apiClient.get<ApiResponse<{ permissions: string[] }>>(
      API_ROUTES.AUTH.ME_PERMISSIONS,
    );
    return normalizePermissionList(response.data.data?.permissions || []);
  },

  async refreshToken(refreshToken: string): Promise<AuthResponse> {
    const response = await apiClient.post<ApiResponse<AuthResponse>>(API_ROUTES.AUTH.REFRESH, {
      refresh_token: refreshToken,
    });
    return response.data.data;
  },

  async logout(refreshToken?: string): Promise<void> {
    const token = refreshToken || localStorage.getItem('refresh_token');
    if (token) {
      await apiClient.post(API_ROUTES.AUTH.LOGOUT, { refresh_token: token });
    }
  },

  async logoutAll(): Promise<void> {
    await apiClient.post(API_ROUTES.AUTH.LOGOUT_ALL);
  },

  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    await apiClient.post(API_ROUTES.AUTH.CHANGE_PASSWORD, {
      old_password: oldPassword,
      new_password: newPassword,
    });
  },

  async forgotPassword(email: string): Promise<{ reset_token?: string; expires_in_minutes: number }> {
    const response = await apiClient.post<ApiResponse<{ reset_token?: string; expires_in_minutes: number }>>(
      API_ROUTES.AUTH.FORGOT_PASSWORD,
      { email }
    );
    return response.data.data;
  },

  async resetPassword(email: string, token: string, newPassword: string): Promise<void> {
    await apiClient.post(API_ROUTES.AUTH.RESET_PASSWORD, {
      email,
      token,
      new_password: newPassword,
    });
  },

  async enable2FA(): Promise<{ secret: string; qr_code: string; otpauth_url: string }> {
    const response = await apiClient.post<ApiResponse<{ secret: string; qr_code: string; otpauth_url: string }>>(
      API_ROUTES.AUTH.TWO_FA_ENABLE
    );
    return response.data.data;
  },

  async verify2FA(code: string): Promise<{ recovery_codes: string[] }> {
    const response = await apiClient.post<ApiResponse<{ recovery_codes: string[] }>>(
      API_ROUTES.AUTH.TWO_FA_VERIFY,
      { code }
    );
    return response.data.data;
  },

  async disable2FA(code: string): Promise<void> {
    await apiClient.post(API_ROUTES.AUTH.TWO_FA_DISABLE, { code });
  },

  async complete2FALogin(tempToken: string, code: string): Promise<AuthResponse> {
    const response = await apiClient.post<ApiResponse<AuthResponse>>(API_ROUTES.AUTH.TWO_FA_LOGIN, {
      temp_token: tempToken,
      code,
    });
    return response.data.data;
  },
};
