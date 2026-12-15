'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { businessService } from '@/services/business.service';
import { authService } from '@/services/auth.service';
import { userService } from '@/services/user.service';
import { settingsService } from '@/services/settings.service';
import { Business, Branch } from '@/types/business.types';
import { AuthUser } from '@/types/auth.types';
import {
  SettingDefinition,
  UpdateSettingPayload,
  type SettingAuditLogEntry,
} from '@/types/settings.types';
import { toast } from 'sonner';

// ─── Legacy hooks (business profile / branches / user profile) ───────────────

export function useBusinessSettings(businessUuid?: string) {
  return useQuery({
    queryKey: ['business-settings', businessUuid],
    queryFn: async () => {
      if (!businessUuid) return null;
      const businesses = await businessService.getBusinesses();
      return businesses.find(b => b.uuid === businessUuid) || null;
    },
    enabled: !!businessUuid,
  });
}

export function useUpdateBusiness() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, data }: { uuid: string; data: Partial<Business> }) =>
      businessService.updateBusiness(uuid, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['business-settings'] });
      queryClient.invalidateQueries({ queryKey: ['businesses'] });
      toast.success('Business credentials updated successfully');
    },
  });
}

export function useBranches(businessUuid?: string) {
  return useQuery({
    queryKey: ['branches', businessUuid],
    queryFn: () => businessService.getBranches(businessUuid),
    enabled: !!businessUuid,
  });
}

export function useCreateBranch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<typeof businessService.createBranch>[0]) =>
      businessService.createBranch(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['branches'] });
      toast.success('New operational branch created');
    },
  });
}

export function useUpdateBranch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      uuid,
      data,
    }: {
      uuid: string;
      data: Parameters<typeof businessService.updateBranch>[1];
    }) => businessService.updateBranch(uuid, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['branches'] });
      toast.success('Branch updated');
    },
  });
}

export function useSettingDefinitionAuditLogs(definitionUuid: string | null) {
  return useQuery({
    queryKey: ['settings-definition-audit', definitionUuid],
    queryFn: (): Promise<SettingAuditLogEntry[]> =>
      settingsService.getDefinitionAuditLogs(definitionUuid!),
    enabled: !!definitionUuid,
  });
}

export function useUserProfile() {
  return useQuery({
    queryKey: ['user-profile'],
    queryFn: () => authService.me(),
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, data }: { uuid: string; data: Partial<AuthUser> | Record<string, unknown> }) =>
      userService.updateUser(uuid, data as Partial<AuthUser>),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-profile'] });
      toast.success('Administrative profile updated');
    },
  });
}

// ─── Settings API hooks ───────────────────────────────────────────────────────

export function useSettingsCategories() {
  return useQuery({
    queryKey: ['settings-categories'],
    queryFn:  settingsService.getCategories,
    staleTime: 5 * 60 * 1000,
  });
}

export function useSettingsDefinitions(categoryUuid?: string) {
  return useQuery({
    queryKey: ['settings-definitions', categoryUuid],
    queryFn:  () => settingsService.getDefinitions(categoryUuid ? { category_uuid: categoryUuid } : {}),
    staleTime: 5 * 60 * 1000,
  });
}

/** Fetch all definitions for all categories at once */
export function useAllDefinitions() {
  return useQuery({
    queryKey: ['settings-definitions-all'],
    queryFn:  () => settingsService.getDefinitions(),
    staleTime: 5 * 60 * 1000,
  });
}

/** Fetch all effective values for a business context */
export function useEffectiveSettings(businessUuid?: string, branchUuid?: string, userUuid?: string) {
  return useQuery({
    queryKey: ['settings-effective', businessUuid, branchUuid, userUuid],
    queryFn:  () => settingsService.getAllEffective({ business_uuid: businessUuid, branch_uuid: branchUuid, user_uuid: userUuid }),
    enabled:  !!businessUuid,
    staleTime: 2 * 60 * 1000,
  });
}

/** Fetch categories + definitions + effective values as one bundle */
export function useSettingsBundle(businessUuid?: string, branchUuid?: string, userUuid?: string) {
  return useQuery({
    queryKey: ['settings-bundle', businessUuid, branchUuid, userUuid],
    queryFn:  () => settingsService.getSettingsBundle(businessUuid, branchUuid, userUuid),
    enabled:  !!businessUuid,
    staleTime: 2 * 60 * 1000,
  });
}

// ─── Mutation hooks ───────────────────────────────────────────────────────────

export function useUpdateBusinessSetting() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateSettingPayload) => settingsService.updateBusinessSetting(payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['settings-effective'] });
      queryClient.invalidateQueries({ queryKey: ['settings-bundle'] });
      toast.success('Setting saved');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to save setting');
    },
  });
}

export function useUpdateUserSetting() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateSettingPayload) => settingsService.updateUserSetting(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings-effective'] });
      queryClient.invalidateQueries({ queryKey: ['settings-bundle'] });
      toast.success('Preference saved');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to save preference');
    },
  });
}

export function useCreateSettingsCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string; description?: string }) =>
      settingsService.createCategory(data),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['settings-categories'] });
      queryClient.invalidateQueries({ queryKey: ['settings-bundle'] });
      toast.success(`Category "${created.name}" created`);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to create category');
    },
  });
}

export function useCreateSettingDefinition() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<SettingDefinition>) =>
      settingsService.createDefinition(data),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['settings-definitions'] });
      queryClient.invalidateQueries({ queryKey: ['settings-definitions-all'] });
      queryClient.invalidateQueries({ queryKey: ['settings-bundle'] });
      toast.success(`Setting "${created.label || created.key}" created`);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to create setting');
    },
  });
}

export function useDeleteSettingsCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => settingsService.deleteCategory(uuid),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings-categories'] });
      queryClient.invalidateQueries({ queryKey: ['settings-bundle'] });
      toast.success('Category deleted');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to delete category');
    },
  });
}

export function useDeleteSettingDefinition() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => settingsService.deleteDefinition(uuid),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings-definitions'] });
      queryClient.invalidateQueries({ queryKey: ['settings-definitions-all'] });
      queryClient.invalidateQueries({ queryKey: ['settings-bundle'] });
      toast.success('Setting deleted');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to delete setting');
    },
  });
}
