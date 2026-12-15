'use client';

import React, { useState, useEffect } from 'react';
import {
  Building2,
  MapPin,
  Mail,
  Phone,
  Plus,
  Edit3,
  Trash2,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Loader2,
  Map,
  Globe,
  Hash,
  Home,
  Warehouse,
  GitBranch,
  MoreHorizontal,
  X,
  Save,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { DataTable } from '@/components/common/DataTable';
import { businessService } from '@/services/business.service';
import { useBusinessStore } from '@/store/business.store';
import { Branch } from '@/types/business.types';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/Modal';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { ColumnDef } from '@tanstack/react-table';

// ─── Helpers ────────────────────────────────────────────────────────────────
const getErrorMessage = (error: unknown, fallback: string) => {
  if (typeof error === 'object' && error && 'response' in error) {
    const r = (error as { response?: { data?: { message?: string } } }).response;
    if (r?.data?.message) return r.data.message;
  }
  return fallback;
};

type BranchType = 'main_branch' | 'sub_branch' | 'warehouse' | 'others';

const BRANCH_TYPE_LABELS: Record<BranchType, string> = {
  main_branch: 'Main Branch',
  sub_branch: 'Sub Branch',
  warehouse: 'Warehouse',
  others: 'Others',
};

const BRANCH_TYPE_ICONS: Record<BranchType, React.ElementType> = {
  main_branch: Home,
  sub_branch: GitBranch,
  warehouse: Warehouse,
  others: MoreHorizontal,
};

// ─── Form State ─────────────────────────────────────────────────────────────
interface BranchFormData {
  name: string;
  branch_type: BranchType;
  is_head_office: boolean;
  phone: string;
  email: string;
  address_line_1: string;
  address_line_2: string;
  city: string;
  state: string;
  country: string;
  postal_code: string;
  timezone: string;
  status: 'active' | 'inactive';
}

const defaultForm = (): BranchFormData => ({
  name: '',
  branch_type: 'sub_branch',
  is_head_office: false,
  phone: '',
  email: '',
  address_line_1: '',
  address_line_2: '',
  city: '',
  state: '',
  country: '',
  postal_code: '',
  timezone: '',
  status: 'active',
});

// ─── Input Component ─────────────────────────────────────────────────────────
function FieldInput({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
        {label}
        {required && <span className="text-destructive ml-0.5">*</span>}
      </label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

const inputCls =
  'w-full h-9 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all placeholder:text-muted-foreground/50';
const selectCls =
  'w-full h-9 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all';

// ─── Create Branch Modal ──────────────────────────────────────────────────────
interface CreateBranchModalProps {
  open: boolean;
  onClose: () => void;
  businessUuid: string;
  onSuccess: () => void;
}

function CreateBranchModal({ open, onClose, businessUuid, onSuccess }: CreateBranchModalProps) {
  const [form, setForm] = useState<BranchFormData>(defaultForm());
  const [errors, setErrors] = useState<Partial<Record<keyof BranchFormData, string>>>({});

  useEffect(() => {
    if (open) {
      setForm(defaultForm());
      setErrors({});
    }
  }, [open]);

  const set = (field: keyof BranchFormData, value: string | boolean) =>
    setForm(prev => ({ ...prev, [field]: value }));

  const validate = () => {
    const e: typeof errors = {};
    if (!form.name.trim()) e.name = 'Branch name is required';
    if (!form.address_line_1.trim()) e.address_line_1 = 'Address is required';
    if (!form.city.trim()) e.city = 'City is required';
    if (!form.country.trim()) e.country = 'Country is required';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
      e.email = 'Invalid email address';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const mutation = useMutation({
    mutationFn: () =>
      businessService.createBranch({
        business_uuid: businessUuid,
        name: form.name.trim(),
        branch_type: form.branch_type,
        is_head_office: form.is_head_office,
        phone: form.phone.trim() || undefined,
        email: form.email.trim() || undefined,
        address_line_1: form.address_line_1.trim(),
        address_line_2: form.address_line_2.trim() || undefined,
        city: form.city.trim(),
        state: form.state.trim() || undefined,
        country: form.country.trim(),
        postal_code: form.postal_code.trim() || undefined,
        timezone: form.timezone.trim() || undefined,
        status: form.status,
      }),
    onSuccess: () => {
      toast.success('Branch created successfully');
      onSuccess();
      onClose();
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to create branch'));
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validate()) mutation.mutate();
  };

  return (
    <Modal open={open} onClose={onClose} title="Add New Branch">
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Basic Info */}
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <FieldInput label="Branch Name" required error={errors.name}>
              <input
                className={inputCls}
                placeholder="e.g. Downtown Office"
                value={form.name}
                onChange={e => set('name', e.target.value)}
              />
            </FieldInput>
          </div>
          <FieldInput label="Branch Type">
            <select
              className={selectCls}
              value={form.branch_type}
              onChange={e => set('branch_type', e.target.value as BranchType)}
            >
              {(Object.keys(BRANCH_TYPE_LABELS) as BranchType[]).map(t => (
                <option key={t} value={t}>{BRANCH_TYPE_LABELS[t]}</option>
              ))}
            </select>
          </FieldInput>
          <FieldInput label="Status">
            <select
              className={selectCls}
              value={form.status}
              onChange={e => set('status', e.target.value as 'active' | 'inactive')}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </FieldInput>
        </div>

        {/* Head Office Toggle */}
        <label className="flex items-center gap-3 cursor-pointer group">
          <div
            className={cn(
              'w-10 h-5 rounded-full transition-colors relative',
              form.is_head_office ? 'bg-primary' : 'bg-muted-foreground/30',
            )}
            onClick={() => set('is_head_office', !form.is_head_office)}
          >
            <div className={cn(
              'absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform',
              form.is_head_office ? 'translate-x-5' : 'translate-x-0',
            )} />
          </div>
          <span className="text-sm font-medium">Set as Head Office</span>
          {form.is_head_office && (
            <span className="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md">HQ</span>
          )}
        </label>

        {/* Contact */}
        <div className="grid grid-cols-2 gap-4">
          <FieldInput label="Phone">
            <input
              className={inputCls}
              placeholder="+1 555 000 0000"
              value={form.phone}
              onChange={e => set('phone', e.target.value)}
            />
          </FieldInput>
          <FieldInput label="Email" error={errors.email}>
            <input
              className={inputCls}
              type="email"
              placeholder="branch@company.com"
              value={form.email}
              onChange={e => set('email', e.target.value)}
            />
          </FieldInput>
        </div>

        {/* Address */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Address</p>
          <FieldInput label="Address Line 1" required error={errors.address_line_1}>
            <input
              className={inputCls}
              placeholder="Street address"
              value={form.address_line_1}
              onChange={e => set('address_line_1', e.target.value)}
            />
          </FieldInput>
          <FieldInput label="Address Line 2">
            <input
              className={inputCls}
              placeholder="Suite, floor, etc."
              value={form.address_line_2}
              onChange={e => set('address_line_2', e.target.value)}
            />
          </FieldInput>
          <div className="grid grid-cols-2 gap-4">
            <FieldInput label="City" required error={errors.city}>
              <input
                className={inputCls}
                placeholder="City"
                value={form.city}
                onChange={e => set('city', e.target.value)}
              />
            </FieldInput>
            <FieldInput label="State / Province">
              <input
                className={inputCls}
                placeholder="State"
                value={form.state}
                onChange={e => set('state', e.target.value)}
              />
            </FieldInput>
            <FieldInput label="Country" required error={errors.country}>
              <input
                className={inputCls}
                placeholder="Country"
                value={form.country}
                onChange={e => set('country', e.target.value)}
              />
            </FieldInput>
            <FieldInput label="Postal Code">
              <input
                className={inputCls}
                placeholder="00000"
                value={form.postal_code}
                onChange={e => set('postal_code', e.target.value)}
              />
            </FieldInput>
          </div>
        </div>

        {/* Timezone */}
        <FieldInput label="Timezone">
          <input
            className={inputCls}
            placeholder="e.g. Asia/Colombo"
            value={form.timezone}
            onChange={e => set('timezone', e.target.value)}
          />
        </FieldInput>

        {/* Actions */}
        <div className="flex justify-end gap-3 pt-2 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-muted transition-all"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 transition-all disabled:opacity-50"
          >
            {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Create Branch
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Edit Branch Modal ────────────────────────────────────────────────────────
interface EditBranchModalProps {
  open: boolean;
  branch: Branch | null;
  onClose: () => void;
  onSuccess: () => void;
}

function EditBranchModal({ open, branch, onClose, onSuccess }: EditBranchModalProps) {
  const [form, setForm] = useState<BranchFormData>(defaultForm());
  const [errors, setErrors] = useState<Partial<Record<keyof BranchFormData, string>>>({});

  useEffect(() => {
    if (open && branch) {
      setForm({
        name: branch.name || '',
        branch_type: 'sub_branch',
        is_head_office: branch.isMain,
        phone: branch.phone || '',
        email: branch.email || '',
        address_line_1: branch.address || '',
        address_line_2: '',
        city: branch.city || '',
        state: '',
        country: '',
        postal_code: '',
        timezone: '',
        status: (branch.status?.toLowerCase() as 'active' | 'inactive') || 'active',
      });
      setErrors({});
    }
  }, [open, branch]);

  const set = (field: keyof BranchFormData, value: string | boolean) =>
    setForm(prev => ({ ...prev, [field]: value }));

  const validate = () => {
    const e: typeof errors = {};
    if (!form.name.trim()) e.name = 'Branch name is required';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
      e.email = 'Invalid email address';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const mutation = useMutation({
    mutationFn: () => {
      const payload: Record<string, string | boolean | undefined> = {};
      if (form.name.trim()) payload.name = form.name.trim();
      if (form.branch_type) payload.branch_type = form.branch_type;
      payload.is_head_office = form.is_head_office;
      if (form.phone.trim()) payload.phone = form.phone.trim();
      if (form.email.trim()) payload.email = form.email.trim();
      if (form.address_line_1.trim()) payload.address_line_1 = form.address_line_1.trim();
      if (form.address_line_2.trim()) payload.address_line_2 = form.address_line_2.trim();
      if (form.city.trim()) payload.city = form.city.trim();
      if (form.state.trim()) payload.state = form.state.trim();
      if (form.country.trim()) payload.country = form.country.trim();
      if (form.postal_code.trim()) payload.postal_code = form.postal_code.trim();
      if (form.timezone.trim()) payload.timezone = form.timezone.trim();
      payload.status = form.status;
      return businessService.updateBranch(branch!.uuid, payload as Parameters<typeof businessService.updateBranch>[1]);
    },
    onSuccess: () => {
      toast.success('Branch updated successfully');
      onSuccess();
      onClose();
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to update branch'));
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validate()) mutation.mutate();
  };

  return (
    <Modal open={open} onClose={onClose} title="Edit Branch">
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Basic Info */}
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <FieldInput label="Branch Name" required error={errors.name}>
              <input
                className={inputCls}
                placeholder="e.g. Downtown Office"
                value={form.name}
                onChange={e => set('name', e.target.value)}
              />
            </FieldInput>
          </div>
          <FieldInput label="Branch Type">
            <select
              className={selectCls}
              value={form.branch_type}
              onChange={e => set('branch_type', e.target.value as BranchType)}
            >
              {(Object.keys(BRANCH_TYPE_LABELS) as BranchType[]).map(t => (
                <option key={t} value={t}>{BRANCH_TYPE_LABELS[t]}</option>
              ))}
            </select>
          </FieldInput>
          <FieldInput label="Status">
            <select
              className={selectCls}
              value={form.status}
              onChange={e => set('status', e.target.value as 'active' | 'inactive')}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </FieldInput>
        </div>

        {/* Head Office Toggle */}
        <label className="flex items-center gap-3 cursor-pointer group">
          <div
            className={cn(
              'w-10 h-5 rounded-full transition-colors relative',
              form.is_head_office ? 'bg-primary' : 'bg-muted-foreground/30',
            )}
            onClick={() => set('is_head_office', !form.is_head_office)}
          >
            <div className={cn(
              'absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform',
              form.is_head_office ? 'translate-x-5' : 'translate-x-0',
            )} />
          </div>
          <span className="text-sm font-medium">Set as Head Office</span>
          {form.is_head_office && (
            <span className="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md">HQ</span>
          )}
        </label>

        {/* Contact */}
        <div className="grid grid-cols-2 gap-4">
          <FieldInput label="Phone">
            <input
              className={inputCls}
              placeholder="+1 555 000 0000"
              value={form.phone}
              onChange={e => set('phone', e.target.value)}
            />
          </FieldInput>
          <FieldInput label="Email" error={errors.email}>
            <input
              className={inputCls}
              type="email"
              placeholder="branch@company.com"
              value={form.email}
              onChange={e => set('email', e.target.value)}
            />
          </FieldInput>
        </div>

        {/* Address */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Address</p>
          <FieldInput label="Address Line 1">
            <input
              className={inputCls}
              placeholder="Street address"
              value={form.address_line_1}
              onChange={e => set('address_line_1', e.target.value)}
            />
          </FieldInput>
          <FieldInput label="Address Line 2">
            <input
              className={inputCls}
              placeholder="Suite, floor, etc."
              value={form.address_line_2}
              onChange={e => set('address_line_2', e.target.value)}
            />
          </FieldInput>
          <div className="grid grid-cols-2 gap-4">
            <FieldInput label="City">
              <input
                className={inputCls}
                placeholder="City"
                value={form.city}
                onChange={e => set('city', e.target.value)}
              />
            </FieldInput>
            <FieldInput label="State / Province">
              <input
                className={inputCls}
                placeholder="State"
                value={form.state}
                onChange={e => set('state', e.target.value)}
              />
            </FieldInput>
            <FieldInput label="Country">
              <input
                className={inputCls}
                placeholder="Country"
                value={form.country}
                onChange={e => set('country', e.target.value)}
              />
            </FieldInput>
            <FieldInput label="Postal Code">
              <input
                className={inputCls}
                placeholder="00000"
                value={form.postal_code}
                onChange={e => set('postal_code', e.target.value)}
              />
            </FieldInput>
          </div>
        </div>

        {/* Timezone */}
        <FieldInput label="Timezone">
          <input
            className={inputCls}
            placeholder="e.g. Asia/Colombo"
            value={form.timezone}
            onChange={e => set('timezone', e.target.value)}
          />
        </FieldInput>

        {/* Actions */}
        <div className="flex justify-end gap-3 pt-2 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-muted transition-all"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 transition-all disabled:opacity-50"
          >
            {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Changes
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function BranchesPage() {
  const { activeBusiness } = useBusinessStore();
  const queryClient = useQueryClient();

  const [showCreate, setShowCreate] = useState(false);
  const [editBranch, setEditBranch] = useState<Branch | null>(null);
  const [deleteBranch, setDeleteBranch] = useState<Branch | null>(null);

  const { data: branches = [], isLoading, error } = useQuery({
    queryKey: ['branches', activeBusiness?.uuid],
    queryFn: () => businessService.getBranches(activeBusiness?.uuid),
    enabled: !!activeBusiness?.uuid,
  });

  const deleteMutation = useMutation({
    mutationFn: (uuid: string) => businessService.deleteBranch(uuid),
    onSuccess: () => {
      toast.success('Branch deleted successfully');
      queryClient.invalidateQueries({ queryKey: ['branches', activeBusiness?.uuid] });
      setDeleteBranch(null);
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to delete branch'));
    },
  });

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ['branches', activeBusiness?.uuid] });
  };

  const columns: ColumnDef<Branch>[] = [
    {
      accessorKey: 'name',
      header: 'Branch Name',
      cell: ({ row }) => {
        const branch = row.original;
        const BranchIcon = BRANCH_TYPE_ICONS['sub_branch'];
        return (
          <div className="flex items-center gap-3">
            <div className={cn(
              'w-9 h-9 rounded-xl flex items-center justify-center font-bold shadow-sm border',
              branch.isMain
                ? 'bg-primary/10 text-primary border-primary/20'
                : 'bg-muted text-muted-foreground border-border/50',
            )}>
              {branch.isMain ? <ShieldCheck className="w-5 h-5" /> : <BranchIcon className="w-4 h-4" />}
            </div>
            <div>
              <p className="font-bold tracking-tight">{branch.name}</p>
              {branch.isMain && (
                <span className="text-[9px] font-bold uppercase tracking-widest text-primary bg-primary/10 px-1.5 py-0.5 rounded-md">
                  Head Office
                </span>
              )}
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: 'contact',
      header: 'Location & Contact',
      cell: ({ row }) => {
        const branch = row.original;
        return (
          <div className="space-y-1">
            {branch.address ? (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate max-w-[200px]">
                  {[branch.address, branch.city].filter(Boolean).join(', ')}
                </span>
              </div>
            ) : null}
            {branch.email ? (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Mail className="w-3 h-3 shrink-0" />
                {branch.email}
              </div>
            ) : null}
            {branch.phone ? (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Phone className="w-3 h-3 shrink-0" />
                {branch.phone}
              </div>
            ) : null}
          </div>
        );
      },
    },
    {
      accessorKey: 'businessId',
      header: 'Business ID',
      cell: ({ row }) => (
        <span className="text-xs font-mono bg-muted/50 px-2 py-1 rounded-lg border border-border/50">
          {row.original.businessId?.slice(0, 8)}…
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const status = row.original.status?.toLowerCase();
        return (
          <div className="flex items-center gap-1.5">
            {status === 'active' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-500" />
            )}
            <span className={cn(
              'text-[10px] font-bold tracking-tight uppercase',
              status === 'active' ? 'text-emerald-500' : 'text-rose-500',
            )}>
              {status}
            </span>
          </div>
        );
      },
    },
    {
      id: 'actions',
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => {
        const branch = row.original;
        return (
          <div className="flex items-center justify-end gap-2">
            <button
              onClick={() => setEditBranch(branch)}
              className="p-2 rounded-xl bg-muted/40 hover:bg-muted transition-all border border-border/50 text-muted-foreground hover:text-primary"
              title="Edit branch"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setDeleteBranch(branch)}
              className="p-2 rounded-xl bg-muted/40 hover:bg-muted transition-all border border-border/50 text-muted-foreground hover:text-destructive"
              title="Delete branch"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        );
      },
    },
  ];

  if (!activeBusiness) {
    return (
      <div className="flex flex-col items-center justify-center p-24 text-center">
        <Building2 className="w-16 h-16 text-muted-foreground/30 mb-4" />
        <h2 className="text-xl font-bold">No Business Selected</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Please select a business from the top menu to view its branches.
        </p>
      </div>
    );
  }

  const activeBranchCount = branches.filter(b => b.status?.toLowerCase() === 'active').length;
  const headOffice = branches.find(b => b.isMain);

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-muted-foreground mb-1">
            <Map className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-widest">Global Operations</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Branch Management</h1>
          <p className="text-muted-foreground mt-1">
            Manage physical and logical branch locations for <b>{activeBusiness.name}</b>.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary rounded-xl text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            Add New Branch
          </button>
        </div>
      </div>

      {/* Snapshot Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-5">
        {[
          {
            label: 'Total Branches',
            value: branches.length.toString(),
            icon: MapPin,
            color: 'text-primary',
          },
          {
            label: 'Active Locations',
            value: activeBranchCount.toString(),
            icon: CheckCircle2,
            color: 'text-emerald-500',
          },
          {
            label: 'Head Office',
            value: headOffice ? headOffice.name : 'None',
            icon: ShieldCheck,
            color: 'text-amber-500',
          },
          {
            label: 'Parent Business',
            value: activeBusiness.name,
            icon: Building2,
            color: 'text-blue-500',
          },
        ].map((stat, i) => (
          <div
            key={i}
            className="glass-card p-5 rounded-2xl border-border/40 shadow-sm flex items-center justify-between group cursor-default"
          >
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1">
                {stat.label}
              </p>
              <h3 className="text-lg font-bold truncate">{stat.value}</h3>
            </div>
            <div className="p-2.5 rounded-xl bg-muted/50 border border-border/50 shrink-0 ml-3 group-hover:bg-primary/10 group-hover:border-primary/20 transition-all">
              <stat.icon className={cn('w-5 h-5', stat.color)} />
            </div>
          </div>
        ))}
      </div>

      {/* Data Table */}
      <div className="space-y-4">
        {isLoading ? (
          <div className="flex items-center justify-center p-24">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <XCircle className="w-12 h-12 text-destructive/50 mb-3" />
            <p className="text-destructive font-bold">Failed to load branches.</p>
            <p className="text-sm text-muted-foreground mb-4">Please check your connection to the API Gateway.</p>
            <button
              onClick={handleRefresh}
              className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-muted transition-all"
            >
              Retry
            </button>
          </div>
        ) : (
          <DataTable columns={columns} data={branches} searchKey="name" />
        )}
      </div>

      {/* Modals */}
      <CreateBranchModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        businessUuid={activeBusiness.uuid}
        onSuccess={handleRefresh}
      />

      <EditBranchModal
        open={!!editBranch}
        branch={editBranch}
        onClose={() => setEditBranch(null)}
        onSuccess={handleRefresh}
      />

      <ConfirmActionModal
        open={!!deleteBranch}
        onClose={() => setDeleteBranch(null)}
        onConfirm={() => deleteMutation.mutate(deleteBranch!.uuid)}
        title="Delete Branch"
        description={`Are you sure you want to delete "${deleteBranch?.name}"? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        pending={deleteMutation.isPending}
      />
    </div>
  );
}
