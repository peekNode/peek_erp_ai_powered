"use client";

import { SignatureInput } from "./SignatureInput";
import { useState, useMemo, useCallback, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  MapPin,
  User,
  ShoppingCart,
  Package,
  Truck,
  DollarSign,
  CreditCard,
  Bell,
  BarChart2,
  ChevronRight,
  Plus,
  Edit2,
  Loader2,
  Save,
  RotateCcw,
  Search,
  AlertTriangle,
  CheckCircle2,
  Settings2,
  Eye,
  EyeOff,
  Shield,
  RefreshCw,
  FolderPlus,
  SlidersHorizontal,
  X,
  Lock,
  Globe,
  GitBranch,
  Hash,
  AlignLeft,
  ToggleLeft,
  List,
  Braces,
  Trash2,
  History,
  KeyRound,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";

import { useBusinessStore } from "@/store/business.store";
import { useAuthStore } from "@/store/authStore";
import {
  useSettingsBundle,
  useUpdateBusinessSetting,
  useUpdateUserSetting,
  useBranches,
  useCreateBranch,
  useUpdateBranch,
  useUserProfile,
  useUpdateProfile,
  useBusinessSettings,
  useUpdateBusiness,
  useCreateSettingsCategory,
  useCreateSettingDefinition,
  useDeleteSettingsCategory,
  useDeleteSettingDefinition,
  useSettingDefinitionAuditLogs,
} from "@/hooks/useSettings";
import {
  SettingDefinition,
  SettingsCategory,
  SettingDataType,
  SettingValidationRules,
  type SettingAuditLogEntry,
} from "@/types/settings.types";

import { PageContainer } from "@/components/layout/PageContainer";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { DataTable } from "@/components/common/DataTable";
import { ColumnDef } from "@tanstack/react-table";
import { Branch } from "@/types/business.types";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { BusinessSettingsForm } from "@/modules/settings/components/BusinessSettingsForm";
import { BranchForm } from "@/modules/settings/components/BranchForm";
import { UserProfileForm } from "@/modules/settings/components/UserProfileForm";
import { PasswordChangeForm } from "@/modules/settings/components/PasswordChangeForm";
import { ProviderSettings } from "@/components/ai/ProviderSettings";
import { cn } from "@/utils/cn";
import { usePermission } from "@/hooks/usePermission";
import { P } from "@/utils/permissionKeys";
import {
  deleteCustomerDisplayPromotion,
  getCustomerDisplayBranchAdmin,
  setCustomerDisplayEnabled,
  setCustomerDisplayInterval,
  updateCustomerDisplayPromotion,
  uploadCustomerDisplayBranding,
  uploadCustomerDisplayPromotion,
  type CustomerDisplayAdminConfig,
  type CustomerDisplayAdminPromotion,
} from "@/services/customerDisplay.service";

// ─── Category metadata ────────────────────────────────────────────────────────

const CATEGORY_META: Record<
  string,
  { icon: React.ElementType; color: string; bgColor: string; description: string }
> = {
  General: {
    icon: Settings2,
    color: "text-slate-600 dark:text-slate-400",
    bgColor:
      "bg-slate-100 border border-slate-200/70 " +
      "dark:bg-slate-900/25 dark:border-slate-700/60",
    description: "Core system preferences and application-wide defaults",
  },
  Sales: {
    icon: ShoppingCart,
    color: "text-emerald-600 dark:text-emerald-400",
    bgColor:
      "bg-emerald-50 border border-emerald-200/70 " +
      "dark:bg-emerald-900/25 dark:border-emerald-700/60",
    description: "Sales workflow rules, thresholds, and customer-facing behaviour",
  },
  Purchase: {
    icon: Truck,
    color: "text-orange-600 dark:text-orange-400",
    bgColor:
      "bg-orange-50 border border-orange-200/70 " +
      "dark:bg-orange-900/25 dark:border-orange-700/60",
    description: "Purchase order policies, approval limits, and supplier terms",
  },
  Inventory: {
    icon: Package,
    color: "text-blue-600 dark:text-blue-400",
    bgColor:
      "bg-blue-50 border border-blue-200/70 " +
      "dark:bg-blue-900/25 dark:border-blue-700/60",
    description: "Stock control, reorder points, and valuation methods",
  },
  Finance: {
    icon: DollarSign,
    color: "text-violet-600 dark:text-violet-400",
    bgColor:
      "bg-violet-50 border border-violet-200/70 " +
      "dark:bg-violet-900/25 dark:border-violet-700/60",
    description: "Currency, tax, and financial reporting configuration",
  },
  Installment: {
    icon: CreditCard,
    color: "text-pink-600 dark:text-pink-400",
    bgColor:
      "bg-pink-50 border border-pink-200/70 " +
      "dark:bg-pink-900/25 dark:border-pink-700/60",
    description: "Instalment plan rules, late-fee policies, and reminders",
  },
  Notification: {
    icon: Bell,
    color: "text-yellow-600 dark:text-yellow-500",
    bgColor:
      "bg-yellow-50 border border-yellow-200/70 " +
      "dark:bg-yellow-900/25 dark:border-yellow-700/60",
    description: "Alert channels, thresholds, and delivery preferences",
  },
  Dashboard: {
    icon: BarChart2,
    color: "text-cyan-600 dark:text-cyan-400",
    bgColor:
      "bg-cyan-50 border border-cyan-200/70 " +
      "dark:bg-cyan-900/25 dark:border-cyan-700/60",
    description: "Dashboard layout, widgets, and analytics display options",
  },
};

const ADMIN_TABS = [
  { id: "profile",   label: "My Profile",       icon: User },
  { id: "branches",  label: "Branches",          icon: MapPin },
  { id: "identity",  label: "Business Identity", icon: Building2 },
  { id: "customer_display", label: "Customer Display", icon: Eye },
] as const;

type AdminTabId = (typeof ADMIN_TABS)[number]["id"];

// ─── CreateCategoryModal ──────────────────────────────────────────────────────

interface CreateCategoryModalProps {
  open:      boolean;
  onClose:   () => void;
  onSubmit:  (data: { name: string; description?: string }) => void;
  isLoading: boolean;
}

function CreateCategoryModal({ open, onClose, onSubmit, isLoading }: CreateCategoryModalProps) {
  const [name, setName]               = useState("");
  const [description, setDescription] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({ name: name.trim(), description: description.trim() || undefined });
  };

  useEffect(() => {
    if (!open) { setName(""); setDescription(""); }
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.15 }}
        className="relative z-10 w-full max-w-md bg-card border border-border rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-border bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
              <FolderPlus className="w-4.5 h-4.5 text-primary" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">New Settings Category</h2>
              <p className="text-xs text-muted-foreground">Group related settings under a named category</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Category Name <span className="text-destructive">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Inventory, Finance, HR"
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted-foreground"
              autoFocus
              required
            />
            <p className="text-[11px] text-muted-foreground">
              Use a clear, concise name — this appears in the sidebar navigation.
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly describe what this category configures…"
              rows={3}
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none placeholder:text-muted-foreground"
            />
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="px-4 py-2 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted border border-border transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim() || isLoading}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FolderPlus className="w-3.5 h-3.5" />
              )}
              Create Category
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

// ─── CreateDefinitionModal ────────────────────────────────────────────────────

const DATA_TYPE_OPTIONS: { value: SettingDataType; label: string; icon: React.ElementType; description: string }[] = [
  { value: "string",  label: "Text",    icon: AlignLeft,   description: "Free-form text or URL" },
  { value: "number",  label: "Number",  icon: Hash,        description: "Integer or decimal value" },
  { value: "boolean", label: "Toggle",  icon: ToggleLeft,  description: "On / Off flag" },
  { value: "select",  label: "Select",  icon: List,        description: "Dropdown with fixed choices" },
  { value: "json",    label: "JSON",    icon: Braces,      description: "Structured JSON object" },
];

interface CreateDefinitionModalProps {
  open:                boolean;
  onClose:             () => void;
  categories:          SettingsCategory[];
  defaultCategoryUuid?: string;
  onSubmit:            (data: Partial<SettingDefinition>) => void;
  isLoading:           boolean;
}

function CreateDefinitionModal({
  open,
  onClose,
  categories,
  defaultCategoryUuid,
  onSubmit,
  isLoading,
}: CreateDefinitionModalProps) {
  const [categoryUuid,   setCategoryUuid]   = useState(defaultCategoryUuid ?? "");
  const [key,            setKey]            = useState("");
  const [label,          setLabel]          = useState("");
  const [dataType,       setDataType]       = useState<SettingDataType>("string");
  const [defaultValue,   setDefaultValue]   = useState("");
  const [selectOptions,  setSelectOptions]  = useState("");  // comma-separated
  const [numMin,         setNumMin]         = useState("");
  const [numMax,         setNumMax]         = useState("");
  const [strMaxLen,      setStrMaxLen]      = useState("");
  const [isUserLevel,    setIsUserLevel]    = useState(false);
  const [isBizLevel,     setIsBizLevel]     = useState(true);
  const [isBranchLevel,  setIsBranchLevel]  = useState(false);
  const [isSystem,       setIsSystem]       = useState(false);
  const [isSecret,       setIsSecret]       = useState(false);

  useEffect(() => {
    if (open) {
      setCategoryUuid(defaultCategoryUuid ?? categories[0]?.uuid ?? "");
      setKey(""); setLabel(""); setDataType("string"); setDefaultValue("");
      setSelectOptions(""); setNumMin(""); setNumMax(""); setStrMaxLen("");
      setIsUserLevel(false); setIsBizLevel(true); setIsBranchLevel(false);
      setIsSystem(false); setIsSecret(false);
    }
  }, [open, defaultCategoryUuid, categories]);

  const buildValidationRules = (): SettingValidationRules | null => {
    if (dataType === "select" && selectOptions.trim()) {
      return { options: selectOptions.split(",").map((o) => o.trim()).filter(Boolean) };
    }
    if (dataType === "number" && (numMin || numMax)) {
      return {
        ...(numMin ? { min: Number(numMin) } : {}),
        ...(numMax ? { max: Number(numMax) } : {}),
      };
    }
    if (dataType === "string" && strMaxLen) {
      return { maxLength: Number(strMaxLen) };
    }
    return null;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!key.trim() || !label.trim() || !categoryUuid) return;
    onSubmit({
      category_uuid:    categoryUuid,
      key:              key.trim().toUpperCase().replace(/\s+/g, "_"),
      label:            label.trim(),
      data_type:        dataType,
      default_value:    defaultValue.trim() || null,
      validation_rules: buildValidationRules(),
      is_user_level:    isUserLevel,
      is_business_level: isBizLevel,
      is_branch_level:  isBranchLevel,
      is_system:        isSystem,
      is_secret:        isSecret,
    });
  };

  if (!open) return null;

  const flagClass = (active: boolean) =>
    cn(
      "flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-all select-none",
      active
        ? "bg-primary/10 border-primary/30 text-primary"
        : "bg-muted/30 border-border text-muted-foreground hover:border-border hover:text-foreground"
    );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.15 }}
        className="relative z-10 w-full max-w-xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-border bg-muted/30 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
              <SlidersHorizontal className="w-4.5 h-4.5 text-primary" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">New Setting Definition</h2>
              <p className="text-xs text-muted-foreground">Define a configurable setting key for the system</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <form onSubmit={handleSubmit} className="flex flex-col overflow-y-auto">
          <div className="p-6 space-y-6">

            {/* Category */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Category <span className="text-destructive">*</span>
              </label>
              <select
                value={categoryUuid}
                onChange={(e) => setCategoryUuid(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                required
              >
                <option value="">Select a category…</option>
                {categories.map((c) => (
                  <option key={c.uuid} value={c.uuid}>{c.name}</option>
                ))}
              </select>
            </div>

            {/* Key + Label */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">
                  Setting Key <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  value={key}
                  onChange={(e) => setKey(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_"))}
                  placeholder="FEATURE_ENABLED"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted-foreground placeholder:font-sans"
                  required
                  autoFocus
                />
                <p className="text-[11px] text-muted-foreground">Auto-formatted to SCREAMING_SNAKE_CASE</p>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">
                  Display Label <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Feature Enabled"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted-foreground"
                  required
                />
              </div>
            </div>

            {/* Data Type */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Data Type <span className="text-destructive">*</span>
              </label>
              <div className="grid grid-cols-5 gap-2">
                {DATA_TYPE_OPTIONS.map(({ value, label: dtLabel, icon: Icon, description }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setDataType(value)}
                    title={description}
                    className={cn(
                      "flex flex-col items-center gap-1.5 p-2.5 rounded-lg border text-xs font-medium transition-all",
                      dataType === value
                        ? "bg-primary/10 border-primary/40 text-primary"
                        : "bg-muted/30 border-border text-muted-foreground hover:text-foreground hover:border-border/80"
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    {dtLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* Validation Rules — conditional */}
            {dataType === "select" && (
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Options <span className="text-destructive">*</span></label>
                <input
                  type="text"
                  value={selectOptions}
                  onChange={(e) => setSelectOptions(e.target.value)}
                  placeholder="option1, option2, option3"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted-foreground"
                />
                <p className="text-[11px] text-muted-foreground">Comma-separated list of allowed values</p>
              </div>
            )}

            {dataType === "number" && (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Minimum</label>
                  <input
                    type="number"
                    value={numMin}
                    onChange={(e) => setNumMin(e.target.value)}
                    placeholder="No minimum"
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted-foreground"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Maximum</label>
                  <input
                    type="number"
                    value={numMax}
                    onChange={(e) => setNumMax(e.target.value)}
                    placeholder="No maximum"
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted-foreground"
                  />
                </div>
              </div>
            )}

            {dataType === "string" && (
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Max Length</label>
                <input
                  type="number"
                  value={strMaxLen}
                  onChange={(e) => setStrMaxLen(e.target.value)}
                  placeholder="No limit"
                  min={1}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted-foreground"
                />
              </div>
            )}

            {/* Default Value */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Default Value</label>
              {dataType === "boolean" ? (
                <div className="flex gap-3">
                  {["true", "false"].map((v) => (
                    <label key={v} className={flagClass(defaultValue === v)}>
                      <input
                        type="radio"
                        name="default_bool"
                        value={v}
                        checked={defaultValue === v}
                        onChange={() => setDefaultValue(v)}
                        className="sr-only"
                      />
                      {v === "true" ? "Enabled (true)" : "Disabled (false)"}
                    </label>
                  ))}
                </div>
              ) : dataType === "json" ? (
                <textarea
                  value={defaultValue}
                  onChange={(e) => setDefaultValue(e.target.value)}
                  placeholder="{}"
                  rows={3}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none placeholder:text-muted-foreground placeholder:font-sans"
                  spellCheck={false}
                />
              ) : (
                <input
                  type={dataType === "number" ? "number" : "text"}
                  value={defaultValue}
                  onChange={(e) => setDefaultValue(e.target.value)}
                  placeholder={dataType === "select" ? selectOptions.split(",")[0]?.trim() || "Select a default…" : "Leave blank for no default"}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted-foreground"
                />
              )}
            </div>

            {/* Flags */}
            <div className="space-y-3">
              <label className="text-sm font-medium text-foreground">Level & Behaviour Flags</label>
              <p className="text-[11px] text-muted-foreground -mt-1">
                Control at which scope this setting can be overridden.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { state: isBizLevel,    setter: setIsBizLevel,    icon: Globe,      label: "Business Level",   desc: "Overridable per business" },
                  { state: isBranchLevel, setter: setIsBranchLevel,  icon: GitBranch,  label: "Branch Level",     desc: "Overridable per branch" },
                  { state: isUserLevel,   setter: setIsUserLevel,    icon: User,       label: "User Level",       desc: "Overridable per user" },
                  { state: isSystem,      setter: setIsSystem,       icon: Shield,     label: "System Critical",  desc: "Requires admin access to change" },
                  { state: isSecret,      setter: setIsSecret,       icon: Lock,       label: "Secret / Masked",  desc: "Value masked in UI" },
                ] as const).map(({ state, setter, icon: FlagIcon, label: flagLabel, desc }) => (
                  <label
                    key={flagLabel}
                    className={cn(
                      "flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all",
                      state
                        ? "bg-primary/5 border-primary/30 text-primary"
                        : "bg-muted/20 border-border text-muted-foreground hover:border-border/80 hover:text-foreground"
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={state}
                      onChange={(e) => setter(e.target.checked)}
                      className="sr-only"
                    />
                    <FlagIcon className={cn("w-4 h-4 mt-0.5 shrink-0", state ? "text-primary" : "text-muted-foreground")} />
                    <div>
                      <div className="text-xs font-semibold">{flagLabel}</div>
                      <div className="text-[11px] opacity-70 mt-0.5">{desc}</div>
                    </div>
                    <div className={cn(
                      "ml-auto w-4 h-4 rounded border flex items-center justify-center shrink-0 mt-0.5 transition-colors",
                      state ? "bg-primary border-primary" : "border-border"
                    )}>
                      {state && <CheckCircle2 className="w-3 h-3 text-primary-foreground" />}
                    </div>
                  </label>
                ))}
              </div>
            </div>

          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-border bg-muted/20 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="px-4 py-2 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted border border-border transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!key.trim() || !label.trim() || !categoryUuid || isLoading}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <SlidersHorizontal className="w-3.5 h-3.5" />
              )}
              Create Setting
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

function formatIsoDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(
      new Date(iso),
    );
  } catch {
    return String(iso);
  }
}

export default function SettingsPage() {
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [activeAdminTab, setActiveAdminTab]  = useState<AdminTabId>("profile");
  const [showAdminSection, setShowAdminSection] = useState(false);
  const [searchQuery, setSearchQuery]        = useState("");
  const [isBranchModalOpen, setIsBranchModalOpen]       = useState(false);
  const [branchEditTarget, setBranchEditTarget]         = useState<Branch | null>(null);
  const [auditDefinitionUuid, setAuditDefinitionUuid]   = useState<string | null>(null);
  const [isCreateCategoryOpen, setIsCreateCategoryOpen] = useState(false);
  const [isCreateDefinitionOpen, setIsCreateDefinitionOpen] = useState(false);
  const [categoryPendingDelete, setCategoryPendingDelete] = useState<SettingsCategory | null>(null);
  const [definitionPendingDelete, setDefinitionPendingDelete] =
    useState<SettingDefinition | null>(null);

  const queryClient         = useQueryClient();
  const { activeBusiness, activeBranch }  = useBusinessStore();
  const { user }            = useAuthStore();
  const { hasPermission }   = usePermission();

  const canReadSettings          = hasPermission(P.ADMINISTRATION_SETTINGS_READ);
  const canUpdateSettings        = hasPermission(P.ADMINISTRATION_SETTINGS_UPDATE);
  const canUpdateBusiness        = hasPermission(P.ADMINISTRATION_BUSINESS_UPDATE);
  const canCreateBranch          = hasPermission(P.ADMINISTRATION_BRANCH_CREATE);
  const canUpdateBranch          = hasPermission(P.ADMINISTRATION_BRANCH_UPDATE);
  const canCreateSettingsSchema = hasPermission(P.ADMINISTRATION_SETTINGS_CATEGORY_CREATE);
  const canCreateDefinition     = hasPermission(P.ADMINISTRATION_SETTINGS_CREATE);
  const canDeleteCategoryPerm   = hasPermission(P.ADMINISTRATION_SETTINGS_CATEGORY_DELETE);
  const canDeleteDefinitionPerm = hasPermission(P.ADMINISTRATION_SETTINGS_DELETE);

  const isElevatedRole = useMemo(
    () =>
      user?.userRoles?.some(
        (ur) => ur.is_active && ["super_admin", "system"].includes(ur.role?.role_type ?? "")
      ) === true,
    [user?.userRoles]
  );

  const showCreateCategory    = canCreateSettingsSchema || isElevatedRole;
  const showCreateDefinition  = canCreateDefinition || isElevatedRole;
  const showDeleteCategory    = canDeleteCategoryPerm || isElevatedRole;
  const showDeleteDefinition  = canDeleteDefinitionPerm || isElevatedRole;

  const createCategory    = useCreateSettingsCategory();
  const createDefinition  = useCreateSettingDefinition();
  const deleteCategory    = useDeleteSettingsCategory();
  const deleteDefinition  = useDeleteSettingDefinition();

  const {
    data: bundle,
    isLoading: bundleLoading,
    isError: bundleError,
    refetch: refetchBundle,
  } = useSettingsBundle(activeBusiness?.uuid, undefined, user?.uuid);

  const { data: business,  isLoading: businessLoading }  = useBusinessSettings(activeBusiness?.uuid);
  const { data: branches = [], isLoading: branchesLoading } = useBranches(activeBusiness?.uuid);
  const { data: profile, isLoading: profileLoading }     = useUserProfile();

  // ── Customer display (branch) ─────────────────────────────────────────────
  const [cdLoading, setCdLoading] = useState(false);
  const [cdConfig, setCdConfig] = useState<CustomerDisplayAdminConfig | null>(null);
  const [cdPromos, setCdPromos] = useState<CustomerDisplayAdminPromotion[]>([]);
  const [cdInterval, setCdInterval] = useState<string>("");

  const refreshCustomerDisplay = useCallback(async () => {
    if (!activeBranch?.uuid) return;
    setCdLoading(true);
    try {
      const data = await getCustomerDisplayBranchAdmin(activeBranch.uuid);
      setCdConfig(data.config);
      setCdPromos(data.promotions || []);
      setCdInterval(String(data.config?.carousel_interval_ms ?? 8000));
    } catch (e: any) {
      toast.error(e?.message || "Failed to load customer display config");
    } finally {
      setCdLoading(false);
    }
  }, [activeBranch?.uuid]);

  useEffect(() => {
    if (activeAdminTab !== "customer_display") return;
    refreshCustomerDisplay();
  }, [activeAdminTab, refreshCustomerDisplay]);

  const [showPasswordChangeForm, setShowPasswordChangeForm] = useState(false);

  useEffect(() => {
    if (profile?.passwordChangeRequired) setShowPasswordChangeForm(true);
  }, [profile?.passwordChangeRequired]);

  const updateBusiness    = useUpdateBusiness();
  const createBranch      = useCreateBranch();
  const updateBranch      = useUpdateBranch();
  const updateProfile     = useUpdateProfile();
  const updateBizSetting  = useUpdateBusinessSetting();
  const updateUserSetting = useUpdateUserSetting();

  const { data: auditLogEntries = [], isLoading: auditLogsLoading } =
    useSettingDefinitionAuditLogs(auditDefinitionUuid);

  // Ordered categories
  const sortedCategories: SettingsCategory[] = useMemo(() => {
    if (!bundle?.categories) return [];
    const order = Object.keys(CATEGORY_META);
    return [...bundle.categories].sort((a, b) => {
      const ia = order.indexOf(a.name);
      const ib = order.indexOf(b.name);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [bundle?.categories]);

  // Auto-select first category on load
  useEffect(() => {
    if (!activeCategory && sortedCategories.length > 0) {
      setActiveCategory(sortedCategories[0].uuid);
    }
  }, [sortedCategories, activeCategory]);

  // Definitions for the active category (filtered by search)
  const activeDefinitions: SettingDefinition[] = useMemo(() => {
    if (!bundle?.definitions || !activeCategory) return [];
    let defs = bundle.definitions[activeCategory] ?? [];
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      defs = defs.filter(
        (d) =>
          d.label?.toLowerCase().includes(q) ||
          d.key.toLowerCase().includes(q)
      );
    }
    return defs;
  }, [bundle?.definitions, activeCategory, searchQuery]);

  const activeCategoryData = useMemo(
    () => sortedCategories.find((c) => c.uuid === activeCategory),
    [sortedCategories, activeCategory]
  );

  // Total settings count per category
  const defCount = useCallback(
    (catUuid: string) => bundle?.definitions?.[catUuid]?.length ?? 0,
    [bundle?.definitions]
  );

  const branchColumns: ColumnDef<Branch>[] = [
    {
      accessorKey: "name",
      header: "Branch Name",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium text-foreground">{row.original.name}</span>
          <span className="text-xs text-muted-foreground">{row.original.code}</span>
        </div>
      ),
    },
    {
      accessorKey: "city",
      header: "Location",
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {[row.original.city, row.original.country].filter(Boolean).join(", ") || "—"}
        </span>
      ),
    },
    {
      accessorKey: "isMain",
      header: "Type",
      cell: ({ row }) => (
        <span
          className={cn(
            "inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border",
            row.original.isMain
              ? "bg-primary/5 text-primary border-primary/20"
              : "bg-muted text-muted-foreground border-border"
          )}
        >
          {row.original.isMain ? "Primary" : "Satellite"}
        </span>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: "actions",
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => (
        <div className="flex justify-end">
          {canUpdateBranch && (
            <button
              type="button"
              title="Edit branch"
              className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
              onClick={() => {
                setBranchEditTarget(row.original);
                setIsBranchModalOpen(true);
              }}
            >
              <Edit2 className="w-4 h-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <PageContainer className="max-w-7xl mx-auto py-8">
      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            System Settings
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Centralised configuration — every change takes effect immediately across the system.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Refresh button */}
          <button
            onClick={() => refetchBundle()}
            disabled={bundleLoading}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium bg-muted text-muted-foreground hover:bg-muted/80 border border-border transition-all"
            title="Refresh settings"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", bundleLoading && "animate-spin")} />
          </button>

          {/* Account & Locations toggle */}
          <button
            onClick={() => setShowAdminSection(!showAdminSection)}
            className={cn(
              "flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-all",
              showAdminSection
                ? "bg-primary/10 text-primary border border-primary/20"
                : "bg-muted text-muted-foreground hover:bg-muted/80 border border-border"
            )}
          >
            <User className="w-4 h-4" />
            Account & Locations
          </button>
        </div>
      </div>

      {/* ── Account & Locations panel ────────────────────────────────────── */}
      <AnimatePresence>
        {showAdminSection && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="mb-8 overflow-hidden"
          >
            <div className="bg-card border border-border rounded-xl shadow-sm">
              <div className="flex border-b border-border px-6 pt-4 gap-1">
                {ADMIN_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveAdminTab(tab.id)}
                    className={cn(
                      "flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-t-md transition-colors -mb-px border-b-2",
                      activeAdminTab === tab.id
                        ? "text-primary border-primary bg-primary/5"
                        : "text-muted-foreground border-transparent hover:text-foreground hover:border-border"
                    )}
                  >
                    <tab.icon className="w-4 h-4" />
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="p-6">
                {activeAdminTab === "profile" &&
                  (profileLoading ? <LoadingSkeleton /> : (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                      <div className="lg:col-span-2 space-y-6">
                        <UserProfileForm
                          initialData={profile}
                          onSubmit={(data) =>
                            updateProfile.mutate({
                              uuid: profile!.uuid,
                              data: {
                                first_name: data.firstName,
                                last_name: data.lastName,
                                email: data.email,
                                phone: data.phone?.trim() ? data.phone.trim() : null,
                              },
                            })
                          }
                          isLoading={updateProfile.isPending}
                        />

                        <div className="pt-2 border-t border-border/50">
                          <AnimatePresence mode="wait" initial={false}>
                            {!showPasswordChangeForm ? (
                              <motion.button
                                key="pwd-cta"
                                type="button"
                                layout
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -6 }}
                                transition={{ duration: 0.2 }}
                                onClick={() => setShowPasswordChangeForm(true)}
                                className={cn(
                                  "group w-full max-w-xl flex items-stretch gap-3 rounded-xl border text-left transition-all",
                                  "border-border/90 bg-card shadow-sm",
                                  "hover:border-primary/35 hover:shadow-md hover:bg-primary/[0.03]",
                                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                                )}
                              >
                                <span className="flex w-12 shrink-0 items-center justify-center rounded-l-xl bg-gradient-to-br from-primary/15 to-primary/5 text-primary">
                                  <KeyRound className="h-5 w-5" strokeWidth={2} />
                                </span>
                                <span className="flex min-w-0 flex-1 flex-col justify-center py-3.5 pr-2">
                                  <span className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                                    Change password
                                  </span>
                                  <span className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                                    Update your sign-in password when you&apos;re ready
                                  </span>
                                </span>
                                <span className="flex items-center pr-3 text-muted-foreground group-hover:text-primary/80">
                                  <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                                </span>
                              </motion.button>
                            ) : (
                              <motion.div
                                key="pwd-form"
                                layout
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -8 }}
                                transition={{ duration: 0.22 }}
                                className="max-w-3xl rounded-xl border border-primary/20 bg-card p-5 shadow-sm ring-1 ring-primary/10"
                              >
                                <div className="flex items-start justify-between gap-2 mb-4">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                      <Lock className="w-4 h-4" />
                                    </span>
                                    <div>
                                      <p className="text-sm font-semibold text-foreground leading-tight">
                                        New password
                                      </p>
                                      <p className="text-[11px] text-muted-foreground mt-0.5">
                                        Enter your current password, then choose a new one.
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setShowPasswordChangeForm(false)}
                                    className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors"
                                  >
                                    Close
                                  </button>
                                </div>
                                <PasswordChangeForm
                                  onCancel={() => setShowPasswordChangeForm(false)}
                                  onSuccess={() => {
                                    queryClient.invalidateQueries({ queryKey: ["user-profile"] });
                                    setShowPasswordChangeForm(false);
                                  }}
                                />
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>

                      <aside className="rounded-2xl border border-border/80 bg-gradient-to-b from-card to-muted/30 shadow-sm ring-1 ring-border/40 h-fit overflow-hidden">
                        <div className="border-b border-border/50 bg-muted/20 px-5 py-4">
                          <h3 className="font-semibold text-foreground flex items-center gap-2.5 text-[15px] tracking-tight">
                            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
                              <Shield className="w-4 h-4" />
                            </span>
                            Account security
                          </h3>
                          <p className="mt-2 text-xs text-muted-foreground leading-relaxed pl-[2.75rem]">
                            Sign-in activity and how you protect this account.
                          </p>
                        </div>

                        <div className="px-5 py-4 space-y-4 text-sm">
                          <dl className="space-y-3.5 text-muted-foreground">
                            <div className="rounded-lg bg-background/60 border border-border/50 px-3 py-2.5">
                              <dt className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/90">
                                Last sign-in
                              </dt>
                              <dd className="text-foreground font-medium mt-1 tabular-nums">
                                {formatIsoDate(profile?.lastLogin ?? profile?.last_login_at)}
                              </dd>
                            </div>
                            <div className="rounded-lg bg-background/60 border border-border/50 px-3 py-2.5">
                              <dt className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/90">
                                Password last changed
                              </dt>
                              <dd className="text-foreground font-medium mt-1 tabular-nums">
                                {formatIsoDate(profile?.lastPasswordChangedAt)}
                              </dd>
                            </div>
                            <div className="rounded-lg bg-background/60 border border-border/50 px-3 py-2.5">
                              <dt className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/90">
                                Two-factor authentication
                              </dt>
                              <dd className="text-foreground font-medium mt-1">
                                {profile?.twoFactorEnabled ? "Enabled" : "Not enabled"}
                              </dd>
                            </div>
                          </dl>

                          {profile?.passwordChangeRequired && (
                            <p className="text-amber-700 dark:text-amber-400 text-xs rounded-lg border border-amber-200/80 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/30 px-3 py-2.5 leading-snug">
                              Your administrator requires you to change your password.
                            </p>
                          )}
                        </div>
                      </aside>
                    </div>
                  ))}

                {activeAdminTab === "identity" &&
                  (businessLoading ? <LoadingSkeleton /> : (
                    <BusinessSettingsForm
                      initialData={business}
                      onSubmit={(data) =>
                        updateBusiness.mutate({ uuid: activeBusiness!.uuid, data })
                      }
                      isLoading={updateBusiness.isPending}
                    />
                  ))}

                {activeAdminTab === "branches" && (
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <p className="text-sm text-muted-foreground">
                        Manage your operational branches and locations.
                      </p>
                      {canCreateBranch && (
                        <button
                          onClick={() => {
                            setBranchEditTarget(null);
                            setIsBranchModalOpen(true);
                          }}
                          className="flex items-center gap-2 bg-foreground text-background hover:bg-foreground/90 px-3 py-1.5 rounded-md text-sm font-medium transition-colors"
                        >
                          <Plus className="w-4 h-4" />
                          New Branch
                        </button>
                      )}
                    </div>
                    <div className="border border-border rounded-lg overflow-hidden">
                      {branchesLoading ? (
                        <LoadingSkeleton className="border-0 p-6" />
                      ) : (
                        <DataTable columns={branchColumns} data={branches} searchKey="name" />
                      )}
                    </div>
                  </div>
                )}

                {activeAdminTab === "customer_display" && (
                  <div className="space-y-6">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-foreground">POS Customer Display</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Configure branch branding and promotion carousel for the customer-facing screen.
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        onClick={refreshCustomerDisplay}
                        disabled={cdLoading || !activeBranch?.uuid}
                      >
                        <RefreshCw className={cn("w-4 h-4 mr-2", cdLoading ? "animate-spin" : "")} />
                        Refresh
                      </Button>
                    </div>

                    {!activeBranch?.uuid ? (
                      <div className="rounded-xl border border-border p-4 text-sm text-muted-foreground">
                        Select a branch to configure customer display.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <div className="lg:col-span-2 space-y-6">
                          {/* Branding */}
                          <div className="rounded-xl border border-border bg-card p-5">
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold">Branch Representation Image</p>
                                <p className="text-xs text-muted-foreground mt-1">
                                  Required to enable the customer display.
                                </p>
                              </div>
                              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium bg-foreground text-background hover:bg-foreground/90 cursor-pointer">
                                <FolderPlus className="w-4 h-4" />
                                Upload
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={async (e) => {
                                    const f = e.target.files?.[0];
                                    if (!f) return;
                                    try {
                                      await uploadCustomerDisplayBranding(activeBranch.uuid, f);
                                      toast.success("Branding image updated");
                                      refreshCustomerDisplay();
                                    } catch (err: any) {
                                      toast.error(err?.message || "Upload failed");
                                    } finally {
                                      e.currentTarget.value = "";
                                    }
                                  }}
                                />
                              </label>
                            </div>
                            <div className="mt-4">
                              {cdConfig?.branding_image_url ? (
                                <div className="overflow-hidden rounded-xl border border-border">
                                  <img
                                    src={cdConfig.branding_image_url}
                                    alt="Branch branding"
                                    className="w-full max-h-64 object-cover bg-muted"
                                  />
                                </div>
                              ) : (
                                <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                                  No branding image uploaded.
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Promotions */}
                          <div className="rounded-xl border border-border bg-card p-5">
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold">Promotion Images</p>
                                <p className="text-xs text-muted-foreground mt-1">
                                  Optional carousel on the customer display.
                                </p>
                              </div>
                              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium bg-muted hover:bg-muted/80 cursor-pointer">
                                <Plus className="w-4 h-4" />
                                Add Promotion
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={async (e) => {
                                    const f = e.target.files?.[0];
                                    if (!f) return;
                                    try {
                                      await uploadCustomerDisplayPromotion(activeBranch.uuid, f);
                                      toast.success("Promotion added");
                                      refreshCustomerDisplay();
                                    } catch (err: any) {
                                      toast.error(err?.message || "Upload failed");
                                    } finally {
                                      e.currentTarget.value = "";
                                    }
                                  }}
                                />
                              </label>
                            </div>

                            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {cdPromos.length === 0 ? (
                                <div className="sm:col-span-2 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                                  No promotions yet.
                                </div>
                              ) : (
                                cdPromos
                                  .slice()
                                  .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
                                  .map((p) => (
                                    <div key={p.uuid} className="rounded-xl border border-border overflow-hidden">
                                      <div className="aspect-[16/9] bg-muted">
                                        <img
                                          src={p.image_url}
                                          alt="Promotion"
                                          className="h-full w-full object-cover"
                                        />
                                      </div>
                                      <div className="p-3 flex items-center justify-between gap-2">
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            try {
                                              await updateCustomerDisplayPromotion(p.uuid, { is_active: !p.is_active });
                                              refreshCustomerDisplay();
                                            } catch (err: any) {
                                              toast.error(err?.message || "Update failed");
                                            }
                                          }}
                                          className={cn(
                                            "text-xs font-bold px-2 py-1 rounded-md border transition-colors",
                                            p.is_active
                                              ? "border-emerald-300/60 bg-emerald-50/60 text-emerald-700"
                                              : "border-border bg-muted/40 text-muted-foreground"
                                          )}
                                        >
                                          {p.is_active ? "Active" : "Inactive"}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            try {
                                              await deleteCustomerDisplayPromotion(p.uuid);
                                              toast.success("Promotion removed");
                                              refreshCustomerDisplay();
                                            } catch (err: any) {
                                              toast.error(err?.message || "Delete failed");
                                            }
                                          }}
                                          className="text-xs font-bold px-2 py-1 rounded-md border border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/15 transition-colors"
                                        >
                                          <Trash2 className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />
                                          Delete
                                        </button>
                                      </div>
                                    </div>
                                  ))
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Controls */}
                        <aside className="space-y-4">
                          <div className="rounded-xl border border-border bg-card p-5">
                            <p className="text-sm font-semibold">Use a customer display</p>
                            <p className="text-xs text-muted-foreground mt-1">
                              On: the billing screen opens the customer screen and shows each bill on it.
                              Off: no customer screen and no bill preview at this branch.
                            </p>
                            <div className="mt-4 flex items-center justify-between">
                              <span className="text-sm font-medium">
                                {cdConfig?.enabled ? "On" : "Off"}
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!cdConfig) return;
                                  try {
                                    await setCustomerDisplayEnabled(activeBranch.uuid, !cdConfig.enabled);
                                    queryClient.invalidateQueries({ queryKey: ["customer-display-status"] });
                                    toast.success(cdConfig.enabled ? "Customer display switched off" : "Customer display switched on");
                                    refreshCustomerDisplay();
                                  } catch (err: any) {
                                    toast.error(err?.message || "Update failed");
                                  }
                                }}
                                className={cn(
                                  "inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors border",
                                  cdConfig?.enabled
                                    ? "bg-emerald-50/60 text-emerald-700 border-emerald-300/60"
                                    : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                                )}
                              >
                                {cdConfig?.enabled ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                {cdConfig?.enabled ? "Turn off" : "Turn on"}
                              </button>
                            </div>
                            {!cdConfig?.branding_image_url && (
                              <div className="mt-4 text-xs text-amber-700 dark:text-amber-400 rounded-lg border border-amber-200/80 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/30 px-3 py-2.5 leading-snug">
                                Upload a branding image before turning it on.
                              </div>
                            )}
                          </div>

                          <div className="rounded-xl border border-border bg-card p-5">
                            <p className="text-sm font-semibold">Carousel Interval</p>
                            <p className="text-xs text-muted-foreground mt-1">
                              Rotation speed for promotions (milliseconds).
                            </p>
                            <div className="mt-3 flex items-center gap-2">
                              <input
                                value={cdInterval}
                                onChange={(e) => setCdInterval(e.target.value)}
                                className="flex-1 h-9 rounded-lg border border-border/60 bg-background px-3 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/20"
                                placeholder="8000"
                              />
                              <Button
                                onClick={async () => {
                                  const n = Number(cdInterval);
                                  if (!Number.isFinite(n) || n < 1000) {
                                    toast.error("Interval must be >= 1000");
                                    return;
                                  }
                                  try {
                                    await setCustomerDisplayInterval(activeBranch.uuid, n);
                                    toast.success("Interval updated");
                                    refreshCustomerDisplay();
                                  } catch (err: any) {
                                    toast.error(err?.message || "Update failed");
                                  }
                                }}
                              >
                                Save
                              </Button>
                            </div>
                          </div>
                        </aside>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Main settings panel ───────────────────────────────────────────── */}
      <div className="flex flex-col lg:flex-row gap-6">

        {/* ── Left sidebar: category navigation ─────────────────────────── */}
        <aside className="w-full lg:w-64 shrink-0">
          <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm sticky top-6">
            <div className="px-4 py-3 border-b border-border">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Configuration Areas
              </p>
            </div>
            <nav className="p-2 space-y-0.5">
              {bundleLoading ? (
                <div className="flex flex-col gap-1.5 p-2">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="h-10 rounded-lg bg-muted animate-pulse" />
                  ))}
                </div>
              ) : bundleError ? (
                <div className="p-4 text-sm text-destructive text-center">
                  Failed to load settings
                </div>
              ) : (
                sortedCategories.map((cat) => {
                  const meta    = CATEGORY_META[cat.name];
                  const Icon    = meta?.icon ?? Settings2;
                  const isActive = activeCategory === cat.uuid;
                  const count   = defCount(cat.uuid);
                  return (
                    <div key={cat.uuid} className="flex items-stretch gap-0.5 rounded-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveCategory(cat.uuid);
                          setSearchQuery("");
                        }}
                        className={cn(
                          "min-w-0 flex-1 flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all",
                          isActive
                            ? "bg-primary/10 text-primary"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={cn(
                              "w-6 h-6 rounded-md flex items-center justify-center shrink-0 shadow-sm",
                              isActive ? "bg-primary/20" : meta?.bgColor
                            )}
                          >
                            <Icon
                              className={cn(
                                "w-3.5 h-3.5",
                                isActive ? "text-primary" : meta?.color
                              )}
                            />
                          </div>
                          <span className="truncate">{cat.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {count > 0 && (
                            <span
                              className={cn(
                                "text-[11px] font-medium px-1.5 py-0.5 rounded-full tabular-nums",
                                isActive
                                  ? "bg-primary/20 text-primary"
                                  : "bg-muted-foreground/10 text-muted-foreground"
                              )}
                            >
                              {count}
                            </span>
                          )}
                          {isActive && <ChevronRight className="w-3 h-3 opacity-60" />}
                        </div>
                      </button>
                      {showDeleteCategory && (
                        <button
                          type="button"
                          title="Delete category"
                          disabled={deleteCategory.isPending}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setCategoryPendingDelete(cat);
                          }}
                          className="shrink-0 px-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </nav>

            {/* Super-admin: Add Category button */}
            {showCreateCategory && !bundleLoading && !bundleError && (
              <div className="p-2 pt-1 border-t border-border mt-1">
                <button
                  onClick={() => setIsCreateCategoryOpen(true)}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-muted-foreground hover:text-primary hover:bg-primary/5 border border-dashed border-border hover:border-primary/30 transition-all"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  New Category
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* ── Right: settings content ────────────────────────────────────── */}
        <main className="flex-1 min-w-0">
          {bundleLoading ? (
            <LoadingSkeleton />
          ) : bundleError ? (
            <ErrorState onRetry={() => refetchBundle()} />
          ) : activeCategoryData ? (
            <motion.div
              key={activeCategory ?? "none"}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
            >
              <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">

                {/* Category header */}
                <div className="p-6 border-b border-border bg-muted/20">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      {(() => {
                        const meta = CATEGORY_META[activeCategoryData.name];
                        const Icon = meta?.icon ?? Settings2;
                        return (
                          <div className={cn("p-2.5 rounded-xl mt-0.5", meta?.bgColor ?? "bg-muted")}>
                            <Icon className={cn("w-5 h-5", meta?.color)} />
                          </div>
                        );
                      })()}
                      <div>
                        <h2 className="text-lg font-semibold text-foreground leading-tight">
                          {activeCategoryData.name}
                        </h2>
                        <p className="text-sm text-muted-foreground mt-1 leading-relaxed max-w-xl">
                          {activeCategoryData.description ||
                            CATEGORY_META[activeCategoryData.name]?.description}
                        </p>
                      </div>
                    </div>

                    {/* Right controls: search + add setting */}
                    <div className="flex items-center gap-2 shrink-0">
                      {showCreateDefinition && (
                        <button
                          onClick={() => setIsCreateDefinitionOpen(true)}
                          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                          title="Add a new setting to this category"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          Add Setting
                        </button>
                      )}
                      <div className="relative hidden sm:flex items-center">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                        <input
                          type="text"
                          placeholder="Search settings…"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="pl-8 pr-3 py-1.5 text-sm rounded-lg bg-background border border-border focus:outline-none focus:ring-2 focus:ring-primary/30 w-48 placeholder:text-muted-foreground"
                        />
                      </div>
                    </div>
                  </div>

                  {/* RBAC notice */}
                  {!canReadSettings && (
                    <div className="mt-4 flex items-center gap-2 text-sm text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-lg px-4 py-2.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      You have read-only access to these settings.
                    </div>
                  )}

                  {/* Stats row */}
                  <div className="mt-4 flex items-center gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <Settings2 className="w-3.5 h-3.5" />
                      {activeDefinitions.length} of {defCount(activeCategoryData.uuid)} setting{defCount(activeCategoryData.uuid) !== 1 ? "s" : ""}
                      {searchQuery && " (filtered)"}
                    </span>
                    {activeDefinitions.some((d) => d.is_system) && (
                      <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                        <Shield className="w-3.5 h-3.5" />
                        Contains system-critical settings
                      </span>
                    )}
                  </div>
                </div>

                {/* Settings list */}
                <div className="divide-y divide-border">
                  {activeCategoryData.name === "AI Assistant" && hasPermission("BACKEND:AI:PROVIDER:READ") && (
                    <ProviderSettings canEdit={hasPermission("BACKEND:AI:PROVIDER:UPDATE")} />
                  )}
                  {activeDefinitions.length === 0 ? (
                    <EmptyState
                      hasSearch={!!searchQuery}
                      onClear={() => setSearchQuery("")}
                    />
                  ) : (
                    activeDefinitions.map((def, idx) => (
                      <SettingRow
                        key={def.uuid}
                        definition={def}
                        currentValue={bundle?.values?.[def.uuid] ?? def.default_value}
                        canEdit={def.is_user_level ? true : canUpdateSettings}
                        isFirst={idx === 0}
                        canViewAudit={canReadSettings}
                        onViewAudit={() => setAuditDefinitionUuid(def.uuid)}
                        canDeleteDefinition={showDeleteDefinition}
                        onRequestDeleteDefinition={
                          showDeleteDefinition ? () => setDefinitionPendingDelete(def) : undefined
                        }
                        onSaveBusiness={(settingUuid, value) =>
                          updateBizSetting.mutateAsync({
                            setting_uuid:  settingUuid,
                            value,
                            target_uuid:   activeBusiness!.uuid,
                            business_uuid: activeBusiness!.uuid,
                          })
                        }
                        onSaveUser={(settingUuid, value) =>
                          updateUserSetting.mutateAsync({
                            setting_uuid:  settingUuid,
                            value,
                            target_uuid:   user!.uuid,
                            business_uuid: activeBusiness?.uuid,
                          })
                        }
                      />
                    ))
                  )}
                </div>
              </div>
            </motion.div>
          ) : (
            !bundleLoading && (
              <div className="flex flex-col items-center justify-center h-64 bg-card border border-border rounded-xl text-muted-foreground">
                <Settings2 className="w-10 h-10 mb-3 opacity-20" />
                <p className="text-sm font-medium">Select a category</p>
                <p className="text-xs mt-1 opacity-70">Choose a configuration area from the left panel.</p>
              </div>
            )
          )}
        </main>
      </div>

      {/* Branch create / edit modal */}
      <Modal
        open={isBranchModalOpen}
        onClose={() => {
          setIsBranchModalOpen(false);
          setBranchEditTarget(null);
        }}
        title={branchEditTarget ? "Edit Branch" : "Create New Branch"}
        description={
          branchEditTarget
            ? "Update this location’s contact and address details."
            : "Add a new physical location to your operational network."
        }
        size="md"
      >
        <BranchForm
          key={branchEditTarget?.uuid ?? "new"}
          initialData={branchEditTarget}
          isEdit={!!branchEditTarget}
          onCancel={() => {
            setIsBranchModalOpen(false);
            setBranchEditTarget(null);
          }}
          onSubmit={(data) => {
            if (branchEditTarget) {
              updateBranch.mutate(
                { uuid: branchEditTarget.uuid, data },
                {
                  onSuccess: () => {
                    setIsBranchModalOpen(false);
                    setBranchEditTarget(null);
                  },
                },
              );
              return;
            }
            createBranch.mutate(
              { business_uuid: activeBusiness!.uuid, ...data },
              {
                onSuccess: () => {
                  setIsBranchModalOpen(false);
                  setBranchEditTarget(null);
                },
              },
            );
          }}
          isLoading={branchEditTarget ? updateBranch.isPending : createBranch.isPending}
        />
      </Modal>

      <Modal
        open={!!auditDefinitionUuid}
        onClose={() => setAuditDefinitionUuid(null)}
        title="Setting change history"
        description="Value changes recorded for this definition (latest first)."
        size="lg"
      >
        <div className="max-h-[min(420px,70vh)] overflow-y-auto space-y-3 pr-1">
          {auditLogsLoading && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-6 justify-center">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading history…
            </div>
          )}
          {!auditLogsLoading && auditLogEntries.length === 0 && (
            <p className="text-sm text-muted-foreground py-6 text-center">
              No changes recorded yet for this setting.
            </p>
          )}
          {!auditLogsLoading &&
            auditLogEntries.map((entry: SettingAuditLogEntry) => (
              <div
                key={entry.uuid}
                className="rounded-lg border border-border/60 bg-muted/10 px-4 py-3 text-sm space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground tabular-nums">
                    {formatIsoDate(entry.changed_at)}
                  </span>
                  <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    {entry.scope} · {entry.scope_id.slice(0, 8)}…
                  </span>
                </div>
                {entry.changer && (
                  <p className="text-xs text-muted-foreground">
                    By {entry.changer.first_name} {entry.changer.last_name}{" "}
                    <span className="opacity-70">({entry.changer.email})</span>
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 font-mono text-[12px]">
                  <div>
                    <span className="text-muted-foreground">From </span>
                    <span className="break-all">{entry.old_value?.startsWith("data:image") ? "Picture" : (entry.old_value ?? "—")}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">To </span>
                    <span className="break-all">{entry.new_value?.startsWith("data:image") ? "Picture" : (entry.new_value ?? "—")}</span>
                  </div>
                </div>
              </div>
            ))}
        </div>
        <div className="flex justify-end pt-4 border-t border-border mt-2">
          <Button type="button" variant="outline" onClick={() => setAuditDefinitionUuid(null)}>
            Close
          </Button>
        </div>
      </Modal>

      {/* Create Category modal (super admin only) */}
      <CreateCategoryModal
        open={isCreateCategoryOpen}
        onClose={() => setIsCreateCategoryOpen(false)}
        onSubmit={(data) =>
          createCategory.mutate(data, {
            onSuccess: () => setIsCreateCategoryOpen(false),
          })
        }
        isLoading={createCategory.isPending}
      />

      {/* Create Definition modal (super admin only) */}
      <CreateDefinitionModal
        open={isCreateDefinitionOpen}
        onClose={() => setIsCreateDefinitionOpen(false)}
        categories={bundle?.categories ?? []}
        defaultCategoryUuid={activeCategory ?? undefined}
        onSubmit={(data) =>
          createDefinition.mutate(data, {
            onSuccess: () => setIsCreateDefinitionOpen(false),
          })
        }
        isLoading={createDefinition.isPending}
      />

      <Modal
        open={!!categoryPendingDelete}
        onClose={() => !deleteCategory.isPending && setCategoryPendingDelete(null)}
        title="Delete category"
        description={
          categoryPendingDelete
            ? `Remove “${categoryPendingDelete.name}” and every setting definition in it. This cannot be undone.`
            : undefined
        }
        size="sm"
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
            <Trash2 className="h-5 w-5" />
          </div>
        }
      >
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={deleteCategory.isPending}
            onClick={() => setCategoryPendingDelete(null)}
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleteCategory.isPending || !categoryPendingDelete}
            onClick={() => {
              if (!categoryPendingDelete) return;
              const cat = categoryPendingDelete;
              deleteCategory.mutate(cat.uuid, {
                onSuccess: () => {
                  setCategoryPendingDelete(null);
                  if (activeCategory === cat.uuid) {
                    const rest = sortedCategories.filter((c) => c.uuid !== cat.uuid);
                    setActiveCategory(rest[0]?.uuid ?? null);
                  }
                },
              });
            }}
            className="rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50"
          >
            {deleteCategory.isPending ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                Deleting…
              </span>
            ) : (
              "Delete category"
            )}
          </button>
        </div>
      </Modal>

      <Modal
        open={!!definitionPendingDelete}
        onClose={() => !deleteDefinition.isPending && setDefinitionPendingDelete(null)}
        title="Delete setting"
        description={
          definitionPendingDelete
            ? `Remove “${definitionPendingDelete.label || definitionPendingDelete.key}”. Business, branch, and user overrides for this key will be removed.`
            : undefined
        }
        size="sm"
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
            <Trash2 className="h-5 w-5" />
          </div>
        }
      >
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={deleteDefinition.isPending}
            onClick={() => setDefinitionPendingDelete(null)}
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleteDefinition.isPending || !definitionPendingDelete}
            onClick={() => {
              if (!definitionPendingDelete) return;
              const def = definitionPendingDelete;
              deleteDefinition.mutate(def.uuid, {
                onSuccess: () => setDefinitionPendingDelete(null),
              });
            }}
            className="rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50"
          >
            {deleteDefinition.isPending ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                Deleting…
              </span>
            ) : (
              "Delete setting"
            )}
          </button>
        </div>
      </Modal>
    </PageContainer>
  );
}

// ─── SettingRow ───────────────────────────────────────────────────────────────

interface SettingRowProps {
  definition:     SettingDefinition;
  currentValue:   string | null;
  canEdit:        boolean;
  isFirst:        boolean;
  canViewAudit?: boolean;
  onViewAudit?: () => void;
  canDeleteDefinition?: boolean;
  onRequestDeleteDefinition?: () => void;
  onSaveBusiness: (uuid: string, value: string) => Promise<void>;
  onSaveUser:     (uuid: string, value: string) => Promise<void>;
}

function SettingRow({
  definition,
  currentValue,
  canEdit,
  isFirst,
  canViewAudit,
  onViewAudit,
  canDeleteDefinition,
  onRequestDeleteDefinition,
  onSaveBusiness,
  onSaveUser,
}: SettingRowProps) {
  const [value, setValue]   = useState(currentValue ?? definition.default_value ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved]   = useState(false);
  const [showSecret, setShowSecret] = useState(false);

  const isDirty     = value !== (currentValue ?? definition.default_value ?? "");
  const isUserLevel = definition.is_user_level;

  useEffect(() => {
    setValue(currentValue ?? definition.default_value ?? "");
  }, [currentValue, definition.default_value]);

  const handleSave = useCallback(async () => {
    if (!isDirty || saving) return;
    setSaving(true);
    try {
      if (isUserLevel) await onSaveUser(definition.uuid, value);
      else             await onSaveBusiness(definition.uuid, value);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "response" in err
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
          : undefined;
      toast.error(msg || "Failed to save setting");
    } finally {
      setSaving(false);
    }
  }, [isDirty, saving, isUserLevel, onSaveUser, onSaveBusiness, definition.uuid, value]);

  const handleReset = useCallback(() => {
    setValue(currentValue ?? definition.default_value ?? "");
  }, [currentValue, definition.default_value]);

  return (
    <div
      className={cn(
        "group flex flex-col sm:flex-row sm:items-center gap-4 px-6 py-4 transition-colors hover:bg-muted/20",
        definition.is_system && "bg-amber-50/40 dark:bg-amber-950/10",
        isDirty && "bg-primary/5"
      )}
    >
      {/* Label + meta */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium text-foreground leading-tight">
            {definition.label || definition.key}
          </span>

          {/* Badges */}
          {isUserLevel && (
            <span className="inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded bg-cyan-100 text-cyan-700 dark:bg-cyan-900/25 dark:text-cyan-200 border border-cyan-200 dark:border-cyan-700/60">
              User
            </span>
          )}
          {definition.is_system && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 dark:bg-amber-900/25 dark:text-amber-200 border border-amber-200 dark:border-amber-700/60">
              <Shield className="w-2.5 h-2.5" />
              System
            </span>
          )}
          {definition.is_secret && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700 dark:bg-red-900/25 dark:text-red-200 border border-red-200 dark:border-red-700/60">
              <EyeOff className="w-2.5 h-2.5" />
              Secret
            </span>
          )}
          {isDirty && (
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
              Unsaved
            </span>
          )}
        </div>

        {/* Key + description */}
        <div className="mt-0.5 flex items-center gap-2">
          <code className="text-[11px] text-muted-foreground/60 font-mono">
            {definition.key}
          </code>
          {!!definition.default_value && !isDirty && (
            <span className="text-[11px] text-muted-foreground/50">
              · default: {definition.is_secret ? "••••••" : String(definition.default_value)}
            </span>
          )}
        </div>
      </div>

      {/* Input + actions */}
      <div className="flex items-center gap-2 sm:min-w-[280px]">
        {!canEdit ? (
          <div className="flex-1 px-3 py-1.5 text-sm text-muted-foreground bg-muted/40 rounded-lg border border-border italic">
            {definition.is_secret ? "••••••••" : definition.validation_rules?.format === "signature" ? (value ? "Signature saved" : "—") : (value || "—")}
          </div>
        ) : definition.validation_rules?.format === "signature" ? (
          <SignatureInput value={value} onChange={setValue} />
        ) : (
          <SettingInput
            dataType={definition.data_type}
            value={value}
            validationRules={definition.validation_rules}
            isSecret={definition.is_secret}
            showSecret={showSecret}
            onToggleSecret={() => setShowSecret((s) => !s)}
            onChange={setValue}
            onEnter={handleSave}
          />
        )}

        {/* Save / Reset */}
        {canEdit && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={handleSave}
              disabled={!isDirty || saving}
              className={cn(
                "p-1.5 rounded-md transition-all",
                isDirty && !saving
                  ? "text-primary hover:bg-primary/10 hover:scale-110"
                  : "text-muted-foreground/30 cursor-not-allowed"
              )}
              title={isDirty ? "Save changes" : "No changes"}
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : saved ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
            </button>
            <AnimatePresence>
              {isDirty && (
                <motion.button
                  initial={{ opacity: 0, width: 0 }}
                  animate={{ opacity: 1, width: "auto" }}
                  exit={{ opacity: 0, width: 0 }}
                  onClick={handleReset}
                  className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors overflow-hidden"
                  title="Discard changes"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        )}

        {canViewAudit && onViewAudit && (
          <button
            type="button"
            onClick={onViewAudit}
            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
            title="View change history"
          >
            <History className="w-3.5 h-3.5" />
          </button>
        )}
        {canDeleteDefinition && onRequestDeleteDefinition && (
          <button
            type="button"
            onClick={onRequestDeleteDefinition}
            className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors shrink-0"
            title="Delete this setting definition"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

// ─── SettingInput ─────────────────────────────────────────────────────────────

interface SettingInputProps {
  dataType:        SettingDataType;
  value:           string;
  validationRules?: any;
  isSecret?:        boolean;
  showSecret?:      boolean;
  onToggleSecret?:  () => void;
  onChange:         (v: string) => void;
  onEnter?:         () => void;
}

function SettingInput({
  dataType,
  value,
  validationRules,
  isSecret,
  showSecret,
  onToggleSecret,
  onChange,
  onEnter,
}: SettingInputProps) {
  const base =
    "w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted-foreground transition-colors";

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && onEnter) onEnter();
  };

  // ── Boolean toggle ─────────────────────────────────────────────────────────
  if (dataType === "boolean") {
    const isOn = value === "true";
    return (
      <div className="flex items-center gap-2 flex-1">
        <button
          onClick={() => onChange(isOn ? "false" : "true")}
          className={cn(
            "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background",
            isOn ? "bg-primary" : "bg-muted-foreground/30"
          )}
          role="switch"
          aria-checked={isOn}
        >
          <span
            className={cn(
              "inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform",
              isOn ? "translate-x-4.5" : "translate-x-0.5"
            )}
          />
        </button>
        <span className="text-xs text-muted-foreground select-none">
          {isOn ? "Enabled" : "Disabled"}
        </span>
      </div>
    );
  }

  // ── Select dropdown ────────────────────────────────────────────────────────
  if (dataType === "select" && validationRules?.options?.length) {
    return (
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(base, "cursor-pointer flex-1")}
      >
        {(validationRules.options as string[]).map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    );
  }

  // ── Number ─────────────────────────────────────────────────────────────────
  if (dataType === "number") {
    return (
      <input
        type="number"
        value={value}
        min={validationRules?.min}
        max={validationRules?.max}
        step={validationRules?.step ?? 1}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKey}
        className={cn(base, "w-36 flex-1")}
      />
    );
  }

  // ── JSON ───────────────────────────────────────────────────────────────────
  if (dataType === "json") {
    return (
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        className={cn(
          base,
          "font-mono text-[12px] resize-none flex-1"
        )}
        placeholder="{}"
        spellCheck={false}
      />
    );
  }

  // ── String / secret ────────────────────────────────────────────────────────
  return (
    <div className="relative flex-1">
      <input
        type={isSecret && !showSecret ? "password" : "text"}
        value={value}
        maxLength={validationRules?.maxLength}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKey}
        className={cn(base, isSecret ? "pr-8" : "")}
        placeholder="Enter value…"
        autoComplete="off"
        spellCheck={false}
      />
      {isSecret && (
        <button
          type="button"
          onClick={onToggleSecret}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
          title={showSecret ? "Hide value" : "Reveal value"}
        >
          {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
        </button>
      )}
    </div>
  );
}

// ─── Empty state ──────────────────────────────────────────────────────────────

function EmptyState({ hasSearch, onClear }: { hasSearch: boolean; onClear: () => void }) {
  return (
    <div className="flex flex-col items-center py-16 text-muted-foreground">
      <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
        <Search className="w-5 h-5 opacity-50" />
      </div>
      {hasSearch ? (
        <>
          <p className="text-sm font-medium">No settings match your search</p>
          <button
            onClick={onClear}
            className="mt-3 text-xs text-primary hover:underline"
          >
            Clear search
          </button>
        </>
      ) : (
        <p className="text-sm">No settings found in this category.</p>
      )}
    </div>
  );
}

// ─── Error state ──────────────────────────────────────────────────────────────

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center h-64 bg-card border border-destructive/20 rounded-xl text-muted-foreground">
      <AlertTriangle className="w-10 h-10 mb-3 text-destructive/60" />
      <p className="text-sm font-medium text-foreground">Failed to load settings</p>
      <p className="text-xs mt-1 mb-4 opacity-70">An error occurred while fetching configuration data.</p>
      <button
        onClick={onRetry}
        className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        Retry
      </button>
    </div>
  );
}

// ─── Loading skeleton ─────────────────────────────────────────────────────────

function LoadingSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 p-6 border border-border rounded-xl bg-card",
        className
      )}
    >
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex items-center justify-between gap-6">
          <div className="flex-1 space-y-2">
            <div className="h-4 w-48 rounded bg-muted animate-pulse" />
            <div className="h-3 w-28 rounded bg-muted/60 animate-pulse" />
          </div>
          <div className="h-8 w-48 rounded-lg bg-muted animate-pulse shrink-0" />
        </div>
      ))}
    </div>
  );
}

