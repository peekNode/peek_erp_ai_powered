'use client';

import React, { useState, useEffect } from 'react';
import {
  Building2,
  Plus,
  Mail,
  Phone,
  Edit3,
  Trash2,
  ShieldCheck,
  MapPin,
  Loader2,
  Globe,
  DollarSign,
  Hash,
  Calendar,
  Save,
  XCircle,
  CheckCircle2,
  BarChart3,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { DataTable } from '@/components/common/DataTable';
import { businessService } from '@/services/business.service';
import { Business } from '@/types/business.types';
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

const INDUSTRY_TYPES = [
  'Retail',
  'Wholesale',
  'Manufacturing',
  'Technology',
  'Healthcare',
  'Education',
  'Finance',
  'Construction',
  'Hospitality',
  'Transportation',
  'Agriculture',
  'Other',
];

const COMMON_CURRENCIES = [
  { code: 'USD', label: 'USD – US Dollar' },
  { code: 'LKR', label: 'LKR – Sri Lankan Rupee' },
  { code: 'EUR', label: 'EUR – Euro' },
  { code: 'GBP', label: 'GBP – British Pound' },
  { code: 'INR', label: 'INR – Indian Rupee' },
  { code: 'AUD', label: 'AUD – Australian Dollar' },
  { code: 'CAD', label: 'CAD – Canadian Dollar' },
  { code: 'SGD', label: 'SGD – Singapore Dollar' },
  { code: 'AED', label: 'AED – UAE Dirham' },
  { code: 'JPY', label: 'JPY – Japanese Yen' },
];

// ─── Form State ──────────────────────────────────────────────────────────────
interface BusinessFormData {
  name: string;
  legal_name: string;
  registration_number: string;
  tax_id: string;
  industry_type: string;
  default_currency: string;
  financial_year_start: string;
  website: string;
  phone: string;
  email: string;
  address_line_1: string;
  address_line_2: string;
  city: string;
  state: string;
  country: string;
  postal_code: string;
}

const defaultForm = (): BusinessFormData => ({
  name: '',
  legal_name: '',
  registration_number: '',
  tax_id: '',
  industry_type: '',
  default_currency: 'USD',
  financial_year_start: `${new Date().getFullYear()}-01-01`,
  website: '',
  phone: '',
  email: '',
  address_line_1: '',
  address_line_2: '',
  city: '',
  state: '',
  country: '',
  postal_code: '',
});

// ─── Shared Input Components ─────────────────────────────────────────────────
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
      {error && <p className="text-xs text-destructive mt-1">{error}</p>}
    </div>
  );
}

const inputCls =
  'w-full h-9 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all placeholder:text-muted-foreground/50';
const selectCls =
  'w-full h-9 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all';

// ─── Section Divider ────────────────────────────────────────────────────────
function Section({ title, icon: Icon }: { title: string; icon: React.ElementType }) {
  return (
    <div className="flex items-center gap-2 pt-2">
      <Icon className="w-3.5 h-3.5 text-primary" />
      <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">{title}</p>
      <div className="flex-1 border-t border-border" />
    </div>
  );
}

// ─── Business Form Fields ────────────────────────────────────────────────────
function BusinessFormFields({
  form,
  errors,
  onChange,
  isEdit,
}: {
  form: BusinessFormData;
  errors: Partial<Record<keyof BusinessFormData, string>>;
  onChange: (field: keyof BusinessFormData, value: string) => void;
  isEdit?: boolean;
}) {
  return (
    <div className="space-y-5">
      {/* Identity */}
      <Section title="Business Identity" icon={Building2} />
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <FieldInput label="Business Name" required error={errors.name}>
            <input
              className={inputCls}
              placeholder="e.g. PeekNode Solutions"
              value={form.name}
              onChange={e => onChange('name', e.target.value)}
            />
          </FieldInput>
        </div>
        <div className="col-span-2">
          <FieldInput label="Legal Name" required={!isEdit} error={errors.legal_name}>
            <input
              className={inputCls}
              placeholder="e.g. PeekNode Solutions (Pvt) Ltd"
              value={form.legal_name}
              onChange={e => onChange('legal_name', e.target.value)}
            />
          </FieldInput>
        </div>
        <FieldInput label="Registration Number" error={errors.registration_number}>
          <input
            className={inputCls}
            placeholder="e.g. PV/123456"
            value={form.registration_number}
            onChange={e => onChange('registration_number', e.target.value)}
          />
        </FieldInput>
        <FieldInput label="Tax ID" error={errors.tax_id}>
          <input
            className={inputCls}
            placeholder="e.g. TAX-987654"
            value={form.tax_id}
            onChange={e => onChange('tax_id', e.target.value)}
          />
        </FieldInput>
        <FieldInput label="Industry Type">
          <select
            className={selectCls}
            value={form.industry_type}
            onChange={e => onChange('industry_type', e.target.value)}
          >
            <option value="">Select industry…</option>
            {INDUSTRY_TYPES.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </FieldInput>
        <FieldInput label="Default Currency" required={!isEdit} error={errors.default_currency}>
          <select
            className={selectCls}
            value={form.default_currency}
            onChange={e => onChange('default_currency', e.target.value)}
          >
            {COMMON_CURRENCIES.map(c => (
              <option key={c.code} value={c.code}>{c.label}</option>
            ))}
          </select>
        </FieldInput>
        <FieldInput label="Financial Year Start" required={!isEdit} error={errors.financial_year_start}>
          <input
            className={inputCls}
            type="date"
            value={form.financial_year_start}
            onChange={e => onChange('financial_year_start', e.target.value)}
          />
        </FieldInput>
      </div>

      {/* Contact */}
      <Section title="Contact Details" icon={Mail} />
      <div className="grid grid-cols-2 gap-4">
        <FieldInput label="Email" error={errors.email}>
          <input
            className={inputCls}
            type="email"
            placeholder="info@company.com"
            value={form.email}
            onChange={e => onChange('email', e.target.value)}
          />
        </FieldInput>
        <FieldInput label="Phone">
          <input
            className={inputCls}
            placeholder="+1 555 000 0000"
            value={form.phone}
            onChange={e => onChange('phone', e.target.value)}
          />
        </FieldInput>
        <div className="col-span-2">
          <FieldInput label="Website">
            <input
              className={inputCls}
              placeholder="https://company.com"
              value={form.website}
              onChange={e => onChange('website', e.target.value)}
            />
          </FieldInput>
        </div>
      </div>

      {/* Address */}
      <Section title="Address" icon={MapPin} />
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <FieldInput label="Address Line 1" required={!isEdit} error={errors.address_line_1}>
            <input
              className={inputCls}
              placeholder="Street address"
              value={form.address_line_1}
              onChange={e => onChange('address_line_1', e.target.value)}
            />
          </FieldInput>
        </div>
        <div className="col-span-2">
          <FieldInput label="Address Line 2">
            <input
              className={inputCls}
              placeholder="Suite, floor, unit, etc."
              value={form.address_line_2}
              onChange={e => onChange('address_line_2', e.target.value)}
            />
          </FieldInput>
        </div>
        <FieldInput label="City" required={!isEdit} error={errors.city}>
          <input
            className={inputCls}
            placeholder="City"
            value={form.city}
            onChange={e => onChange('city', e.target.value)}
          />
        </FieldInput>
        <FieldInput label="State / Province">
          <input
            className={inputCls}
            placeholder="State"
            value={form.state}
            onChange={e => onChange('state', e.target.value)}
          />
        </FieldInput>
        <FieldInput label="Country" required={!isEdit} error={errors.country}>
          <input
            className={inputCls}
            placeholder="Country"
            value={form.country}
            onChange={e => onChange('country', e.target.value)}
          />
        </FieldInput>
        <FieldInput label="Postal Code">
          <input
            className={inputCls}
            placeholder="00000"
            value={form.postal_code}
            onChange={e => onChange('postal_code', e.target.value)}
          />
        </FieldInput>
      </div>
    </div>
  );
}

// ─── Create Business Modal ────────────────────────────────────────────────────
interface CreateBusinessModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

function CreateBusinessModal({ open, onClose, onSuccess }: CreateBusinessModalProps) {
  const [form, setForm] = useState<BusinessFormData>(defaultForm());
  const [errors, setErrors] = useState<Partial<Record<keyof BusinessFormData, string>>>({});

  useEffect(() => {
    if (open) {
      setForm(defaultForm());
      setErrors({});
    }
  }, [open]);

  const onChange = (field: keyof BusinessFormData, value: string) =>
    setForm(prev => ({ ...prev, [field]: value }));

  const validate = () => {
    const e: typeof errors = {};
    if (!form.name.trim()) e.name = 'Business name is required';
    if (!form.legal_name.trim()) e.legal_name = 'Legal name is required';
    if (!form.default_currency.trim()) e.default_currency = 'Currency is required';
    if (!form.financial_year_start) e.financial_year_start = 'Financial year start is required';
    if (!form.country.trim()) e.country = 'Country is required';
    if (!form.address_line_1.trim()) e.address_line_1 = 'Address is required';
    if (!form.city.trim()) e.city = 'City is required';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
      e.email = 'Invalid email';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const mutation = useMutation({
    mutationFn: () =>
      businessService.createBusiness({
        name: form.name.trim(),
        legal_name: form.legal_name.trim(),
        registration_number: form.registration_number.trim() || undefined,
        tax_id: form.tax_id.trim() || undefined,
        industry_type: form.industry_type || undefined,
        default_currency: form.default_currency,
        financial_year_start: form.financial_year_start,
        website: form.website.trim() || undefined,
        phone: form.phone.trim() || undefined,
        email: form.email.trim() || undefined,
        address_line_1: form.address_line_1.trim(),
        address_line_2: form.address_line_2.trim() || undefined,
        city: form.city.trim(),
        state: form.state.trim() || undefined,
        country: form.country.trim(),
        postal_code: form.postal_code.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success('Business registered successfully');
      onSuccess();
      onClose();
    },
    onError: (err) => toast.error(getErrorMessage(err, 'Failed to register business')),
  });

  return (
    <Modal open={open} onClose={onClose} title="Register New Business" size="lg">
      <form
        onSubmit={e => { e.preventDefault(); if (validate()) mutation.mutate(); }}
        className="space-y-1 max-h-[70vh] overflow-y-auto pr-1"
      >
        <BusinessFormFields form={form} errors={errors} onChange={onChange} />

        <div className="flex justify-end gap-3 pt-4 border-t border-border sticky bottom-0 bg-background pb-1">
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
            Register Business
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Edit Business Modal ──────────────────────────────────────────────────────
interface EditBusinessModalProps {
  open: boolean;
  business: Business | null;
  onClose: () => void;
  onSuccess: () => void;
}

function EditBusinessModal({ open, business, onClose, onSuccess }: EditBusinessModalProps) {
  const [form, setForm] = useState<BusinessFormData>(defaultForm());
  const [errors, setErrors] = useState<Partial<Record<keyof BusinessFormData, string>>>({});

  useEffect(() => {
    if (open && business) {
      setForm({
        name: business.name || '',
        legal_name: business.legalName || '',
        registration_number: business.registrationNumber || '',
        tax_id: business.taxId || '',
        industry_type: business.industryType || '',
        default_currency: business.defaultCurrency || 'USD',
        financial_year_start: `${new Date().getFullYear()}-01-01`,
        website: business.website || '',
        phone: business.phone || '',
        email: business.email || '',
        address_line_1: business.address || '',
        address_line_2: '',
        city: business.city || '',
        state: '',
        country: business.country || '',
        postal_code: '',
      });
      setErrors({});
    }
  }, [open, business]);

  const onChange = (field: keyof BusinessFormData, value: string) =>
    setForm(prev => ({ ...prev, [field]: value }));

  const validate = () => {
    const e: typeof errors = {};
    if (!form.name.trim()) e.name = 'Business name is required';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
      e.email = 'Invalid email';
    if (form.default_currency && !/^[A-Z]{3}$/.test(form.default_currency))
      e.default_currency = 'Must be a 3-letter ISO code (e.g. USD)';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const mutation = useMutation({
    mutationFn: () => {
      const payload: Record<string, string | undefined> = {};
      if (form.name.trim()) payload.name = form.name.trim();
      if (form.legal_name.trim()) payload.legal_name = form.legal_name.trim();
      if (form.registration_number.trim()) payload.registration_number = form.registration_number.trim();
      if (form.tax_id.trim()) payload.tax_id = form.tax_id.trim();
      if (form.industry_type) payload.industry_type = form.industry_type;
      if (form.default_currency) payload.default_currency = form.default_currency;
      if (form.financial_year_start) payload.financial_year_start = form.financial_year_start;
      if (form.website.trim()) payload.website = form.website.trim();
      if (form.phone.trim()) payload.phone = form.phone.trim();
      if (form.email.trim()) payload.email = form.email.trim();
      if (form.address_line_1.trim()) payload.address_line_1 = form.address_line_1.trim();
      if (form.address_line_2.trim()) payload.address_line_2 = form.address_line_2.trim();
      if (form.city.trim()) payload.city = form.city.trim();
      if (form.state.trim()) payload.state = form.state.trim();
      if (form.country.trim()) payload.country = form.country.trim();
      if (form.postal_code.trim()) payload.postal_code = form.postal_code.trim();
      return businessService.updateBusiness(business!.uuid, payload);
    },
    onSuccess: () => {
      toast.success('Business updated successfully');
      onSuccess();
      onClose();
    },
    onError: (err) => toast.error(getErrorMessage(err, 'Failed to update business')),
  });

  return (
    <Modal open={open} onClose={onClose} title="Edit Business" size="lg">
      <form
        onSubmit={e => { e.preventDefault(); if (validate()) mutation.mutate(); }}
        className="space-y-1 max-h-[70vh] overflow-y-auto pr-1"
      >
        <BusinessFormFields form={form} errors={errors} onChange={onChange} isEdit />

        <div className="flex justify-end gap-3 pt-4 border-t border-border sticky bottom-0 bg-background pb-1">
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
export default function BusinessesPage() {
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [editBusiness, setEditBusiness] = useState<Business | null>(null);
  const [deleteBusiness, setDeleteBusiness] = useState<Business | null>(null);

  const { data: businesses = [], isLoading, error } = useQuery({
    queryKey: ['businesses'],
    queryFn: () => businessService.getBusinesses(),
  });

  const deleteMutation = useMutation({
    mutationFn: (uuid: string) => businessService.deleteBusiness(uuid),
    onSuccess: () => {
      toast.success('Business deleted successfully');
      queryClient.invalidateQueries({ queryKey: ['businesses'] });
      setDeleteBusiness(null);
    },
    onError: (err) => toast.error(getErrorMessage(err, 'Failed to delete business')),
  });

  const handleRefresh = () => queryClient.invalidateQueries({ queryKey: ['businesses'] });

  const activeCount = businesses.filter(b => b.status?.toLowerCase() === 'active').length;
  const inactiveCount = businesses.length - activeCount;

  const columns: ColumnDef<Business>[] = [
    {
      accessorKey: 'name',
      header: 'Business Name',
      cell: ({ row }) => {
        const business = row.original;
        return (
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-bold text-lg shadow-sm border border-primary/10 shrink-0">
              {business.name[0]?.toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="font-bold tracking-tight truncate">{business.name}</p>
              {business.legalName && (
                <p className="text-[10px] text-muted-foreground truncate">{business.legalName}</p>
              )}
              {business.industryType && (
                <span className="text-[9px] font-bold uppercase tracking-widest text-primary bg-primary/10 px-1.5 py-0.5 rounded-md">
                  {business.industryType}
                </span>
              )}
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: 'contact',
      header: 'Contact Info',
      cell: ({ row }) => {
        const b = row.original;
        return (
          <div className="space-y-1">
            {b.email && (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Mail className="w-3 h-3 shrink-0" />
                <span className="truncate">{b.email}</span>
              </div>
            )}
            {b.phone && (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Phone className="w-3 h-3 shrink-0" />
                {b.phone}
              </div>
            )}
            {b.website && (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Globe className="w-3 h-3 shrink-0" />
                <a
                  href={b.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="truncate hover:text-primary transition-colors"
                >
                  {b.website.replace(/^https?:\/\//, '')}
                </a>
              </div>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: 'registrationNumber',
      header: 'Reg. / Tax',
      cell: ({ row }) => {
        const b = row.original;
        return (
          <div className="space-y-1">
            {b.registrationNumber && (
              <div className="flex items-center gap-1.5">
                <Hash className="w-3 h-3 text-muted-foreground" />
                <span className="text-xs font-mono">{b.registrationNumber}</span>
              </div>
            )}
            {b.taxId && (
              <div className="flex items-center gap-1.5">
                <DollarSign className="w-3 h-3 text-muted-foreground" />
                <span className="text-xs font-mono">{b.taxId}</span>
              </div>
            )}
            {!b.registrationNumber && !b.taxId && (
              <span className="text-xs text-muted-foreground/50">—</span>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: 'defaultCurrency',
      header: 'Currency',
      cell: ({ row }) => (
        <span className="text-xs font-mono font-bold bg-muted/60 px-2 py-1 rounded-lg border border-border/50">
          {row.original.defaultCurrency || '—'}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const status = row.original.status?.toLowerCase();
        const isActive = status === 'active';
        return (
          <div className="flex items-center gap-1.5">
            {isActive ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-500" />
            )}
            <span className={cn(
              'text-[10px] font-bold tracking-tight uppercase',
              isActive ? 'text-emerald-500' : 'text-rose-500',
            )}>
              {status || 'unknown'}
            </span>
          </div>
        );
      },
    },
    {
      id: 'actions',
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => {
        const business = row.original;
        return (
          <div className="flex items-center justify-end gap-2">
            <button
              onClick={() => setEditBusiness(business)}
              className="p-2 rounded-xl bg-muted/40 hover:bg-muted transition-all border border-border/50 text-muted-foreground hover:text-primary"
              title="Edit business"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setDeleteBusiness(business)}
              className="p-2 rounded-xl bg-muted/40 hover:bg-muted transition-all border border-border/50 text-muted-foreground hover:text-destructive"
              title="Delete business"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        );
      },
    },
  ];

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center">
        <XCircle className="w-12 h-12 text-destructive/50 mb-3" />
        <p className="text-destructive font-bold">Failed to load businesses.</p>
        <p className="text-sm text-muted-foreground mb-4">Please check your connection to the API Gateway.</p>
        <button
          onClick={handleRefresh}
          className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-muted transition-all"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-muted-foreground mb-1">
            <ShieldCheck className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-widest">System Management</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Business Management</h1>
          <p className="text-muted-foreground mt-1">
            Manage all registered businesses and their configurations.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary rounded-xl text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            Register Business
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-5">
        {[
          {
            label: 'Total Businesses',
            value: businesses.length.toString(),
            icon: Building2,
            color: 'text-primary',
          },
          {
            label: 'Active',
            value: activeCount.toString(),
            icon: CheckCircle2,
            color: 'text-emerald-500',
          },
          {
            label: 'Inactive / Suspended',
            value: inactiveCount.toString(),
            icon: XCircle,
            color: 'text-rose-500',
          },
          {
            label: 'Industries',
            value: [...new Set(businesses.map(b => b.industryType).filter(Boolean))].length.toString(),
            icon: BarChart3,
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
              <h3 className="text-xl font-bold">{isLoading ? '—' : stat.value}</h3>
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
        ) : (
          <DataTable columns={columns} data={businesses} searchKey="name" />
        )}
      </div>

      {/* Modals */}
      <CreateBusinessModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onSuccess={handleRefresh}
      />

      <EditBusinessModal
        open={!!editBusiness}
        business={editBusiness}
        onClose={() => setEditBusiness(null)}
        onSuccess={handleRefresh}
      />

      <ConfirmActionModal
        open={!!deleteBusiness}
        onClose={() => setDeleteBusiness(null)}
        onConfirm={() => deleteMutation.mutate(deleteBusiness!.uuid)}
        title="Delete Business"
        description={`Are you sure you want to delete "${deleteBusiness?.name}"? This will also delete all its branches and cannot be undone.`}
        confirmLabel="Delete Business"
        variant="destructive"
        pending={deleteMutation.isPending}
      />
    </div>
  );
}
