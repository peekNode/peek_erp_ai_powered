/** ─────────────────────────────────────────────────────────────────────────────
 * Settings Types
 * ─────────────────────────────────────────────────────────────────────────────
 */

export type SettingDataType = 'string' | 'number' | 'boolean' | 'select' | 'json';

export interface SettingValidationRules {
  min?:       number;
  max?:       number;
  maxLength?: number;
  options?:   string[];
  pattern?:   string;
  /** "signature": drawn or uploaded picture */
  format?:    string;
}

export interface SettingDefinition {
  uuid:             string;
  category_uuid:    string;
  key:              string;
  label:            string;
  data_type:        SettingDataType;
  default_value:    string | null;
  validation_rules: SettingValidationRules | null;
  is_user_level:    boolean;
  is_business_level:boolean;
  is_branch_level:  boolean;
  is_secret:        boolean;
  is_system:        boolean;
  category?: {
    uuid: string;
    name: string;
  };
}

export interface SettingsCategory {
  uuid:        string;
  name:        string;
  description: string | null;
}

export interface EffectiveSetting {
  key:   string;
  value: string | null;
  definition: {
    uuid:      string;
    label:     string;
    data_type: SettingDataType;
    is_secret: boolean;
  };
}

export interface SettingsBundle {
  categories: SettingsCategory[];
  definitions: Record<string, SettingDefinition[]>; // category_uuid → definitions
  values:     Record<string, string | null>;         // definition_uuid → current value
}

/** A single setting row as displayed in the UI */
export interface SettingRow extends SettingDefinition {
  currentValue: string | null;
  isDirty:      boolean;
}

export interface UpdateSettingPayload {
  setting_uuid:  string;
  value:         string;
  target_uuid:   string;       // businessUuid | branchUuid | userUuid
  business_uuid?: string;
  branch_uuid?:   string;
}

/** Row from GET /settings/definitions/:uuid/audit-logs */
export interface SettingAuditLogEntry {
  uuid: string;
  setting_uuid: string;
  scope: string;
  scope_id: string;
  old_value: string | null;
  new_value: string | null;
  changed_at: string;
  changer?: {
    uuid: string;
    first_name: string;
    last_name: string;
    email: string;
  } | null;
}
