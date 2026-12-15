import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import { AuthUser } from '@/types/auth.types';
import { ApiResponse } from '@/types/api.types';

export const userService = {
  async getUsers(params?: Record<string, any>): Promise<AuthUser[]> {
    const response = await apiClient.get<ApiResponse<{ users: AuthUser[]; pagination: any }>>(
      API_ROUTES.USERS.BASE,
      { params },
    );
    return response.data.data.users;
  },

  async getUserByUuid(uuid: string): Promise<AuthUser> {
    const response = await apiClient.get<ApiResponse<AuthUser>>(API_ROUTES.USERS.BY_UUID(uuid));
    return response.data.data;
  },

  async createUser(data: {
    email: string;
    password: string;
    username: string;
    first_name?: string;
    last_name?: string;
    account_type?: 'external' | 'internal';
    role_uuid?: string;
    branch_uuid?: string;
  }): Promise<AuthUser> {
    const response = await apiClient.post<ApiResponse<AuthUser>>(API_ROUTES.USERS.BASE, data);
    return response.data.data;
  },

  async updateUser(uuid: string, data: Partial<AuthUser>): Promise<AuthUser> {
    const response = await apiClient.patch<ApiResponse<AuthUser>>(
      API_ROUTES.USERS.BY_UUID(uuid),
      data,
    );
    return response.data.data;
  },

  async deleteUser(uuid: string): Promise<void> {
    await apiClient.delete(API_ROUTES.USERS.BY_UUID(uuid));
  },

  async activateUser(uuid: string): Promise<AuthUser> {
    const response = await apiClient.patch<ApiResponse<AuthUser>>(API_ROUTES.USERS.BY_UUID(uuid), {
      status: 'active',
    });
    return response.data.data;
  },

  async deactivateUser(uuid: string): Promise<AuthUser> {
    const response = await apiClient.patch<ApiResponse<AuthUser>>(API_ROUTES.USERS.BY_UUID(uuid), {
      status: 'inactive',
    });
    return response.data.data;
  },

  async lockUser(uuid: string): Promise<AuthUser> {
    const response = await apiClient.patch<ApiResponse<AuthUser>>(API_ROUTES.USERS.BY_UUID(uuid), {
      status: 'locked',
    });
    return response.data.data;
  },
};
