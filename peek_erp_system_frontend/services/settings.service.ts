import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import type {
  SettingDefinition,
  SettingsCategory,
  UpdateSettingPayload,
  SettingAuditLogEntry,
} from '@/types/settings.types';

// ─────────────────────────────────────────────────────────────────────────────
// Settings Service
// ─────────────────────────────────────────────────────────────────────────────

export const settingsService = {
  // ── Categories ─────────────────────────────────────────────────────────────

  async getCategories(): Promise<SettingsCategory[]> {
    const res = await apiClient.get(API_ROUTES.SETTINGS.CATEGORIES);
    return res.data?.data ?? [];
  },

  async createCategory(data: { name: string; description?: string }): Promise<SettingsCategory> {
    const res = await apiClient.post(API_ROUTES.SETTINGS.CATEGORIES, data);
    return res.data?.data;
  },

  async deleteCategory(uuid: string): Promise<void> {
    await apiClient.delete(`${API_ROUTES.SETTINGS.CATEGORIES}/${uuid}`);
  },

  // ── Definitions ────────────────────────────────────────────────────────────

  async getDefinitions(params?: { category_uuid?: string; level?: string }): Promise<SettingDefinition[]> {
    const res = await apiClient.get(API_ROUTES.SETTINGS.DEFINITIONS, { params });
    return res.data?.data ?? [];
  },

  async createDefinition(data: Partial<SettingDefinition>): Promise<SettingDefinition> {
    const res = await apiClient.post(API_ROUTES.SETTINGS.DEFINITIONS, data);
    return res.data?.data;
  },

  async deleteDefinition(uuid: string): Promise<void> {
    await apiClient.delete(`${API_ROUTES.SETTINGS.DEFINITIONS}/${uuid}`);
  },

  async updateDefinition(uuid: string, data: Partial<SettingDefinition>): Promise<SettingDefinition> {
    const res = await apiClient.patch(`${API_ROUTES.SETTINGS.DEFINITIONS}/${uuid}`, data);
    return res.data?.data;
  },

  async getDefinitionAuditLogs(definitionUuid: string): Promise<SettingAuditLogEntry[]> {
    const res = await apiClient.get(
      `${API_ROUTES.SETTINGS.DEFINITIONS}/${definitionUuid}/audit-logs`,
    );
    return res.data?.data ?? [];
  },

  // ── Values ─────────────────────────────────────────────────────────────────

  /**
   * Fetch ALL effective settings for a context.
   * Returns a flat list of { key, value, definition } objects.
   */
  async getAllEffective(params: {
    business_uuid?: string;
    branch_uuid?:   string;
    user_uuid?:     string;
    category_uuid?: string;
  }) {
    const res = await apiClient.get(API_ROUTES.SETTINGS.ALL_EFFECTIVE, { params });
    return res.data?.data ?? [];
  },

  /**
   * Get effective value for a single key.
   */
  async getEffective(params: {
    key:           string;
    category_uuid: string;
    business_uuid?: string;
    branch_uuid?:   string;
    user_uuid?:     string;
  }) {
    const res = await apiClient.get(API_ROUTES.SETTINGS.EFFECTIVE, { params });
    return res.data?.data;
  },

  // ── Updates ────────────────────────────────────────────────────────────────

  async updateBusinessSetting(payload: UpdateSettingPayload): Promise<void> {
    await apiClient.patch(API_ROUTES.SETTINGS.BUSINESS, payload);
  },

  async updateBranchSetting(payload: UpdateSettingPayload): Promise<void> {
    await apiClient.patch(API_ROUTES.SETTINGS.BRANCH, payload);
  },

  async updateUserSetting(payload: UpdateSettingPayload): Promise<void> {
    await apiClient.patch(API_ROUTES.SETTINGS.USER, payload);
  },

  // ── Convenience: get all definitions grouped by category ───────────────────

  async getDefinitionsByCategory(): Promise<Record<string, SettingDefinition[]>> {
    const [categories, definitions] = await Promise.all([
      settingsService.getCategories(),
      settingsService.getDefinitions(),
    ]);
    const catMap: Record<string, SettingDefinition[]> = {};
    for (const cat of categories) {
      catMap[cat.uuid] = definitions.filter((d) => d.category_uuid === cat.uuid);
    }
    return catMap;
  },

  /**
   * Build a complete settings bundle: categories + definitions + current values
   * for a given business context.
   *
   * Returns:
   *   categories   - ordered list of categories
   *   definitions  - Record<categoryUuid, SettingDefinition[]>
   *   values       - Record<definitionUuid, effectiveValue>
   */
  async getSettingsBundle(businessUuid?: string, branchUuid?: string, userUuid?: string) {
    const [categories, allDefs, effectiveList] = await Promise.all([
      settingsService.getCategories(),
      settingsService.getDefinitions(),
      businessUuid
        ? settingsService.getAllEffective({
            business_uuid: businessUuid,
            branch_uuid:   branchUuid,
            user_uuid:     userUuid,
          })
        : Promise.resolve([]),
    ]);

    // Group definitions by category_uuid
    const definitions: Record<string, SettingDefinition[]> = {};
    for (const cat of categories) {
      definitions[cat.uuid] = [];
    }
    for (const def of allDefs) {
      if (definitions[def.category_uuid]) {
        definitions[def.category_uuid].push(def);
      } else {
        definitions[def.category_uuid] = [def];
      }
    }

    // Build value map: definition_uuid → effective_value
    const values: Record<string, string | null> = {};
    for (const eff of effectiveList) {
      if (eff.definition?.uuid) {
        values[eff.definition.uuid] = eff.value ?? null;
      }
    }

    return { categories, definitions, values };
  },
};
