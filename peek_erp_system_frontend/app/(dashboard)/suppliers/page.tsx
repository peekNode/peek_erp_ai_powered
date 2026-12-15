'use client';

import { useState } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import {
  Building2,
  Plus,
  Edit3,
  Mail,
  Phone,
  RefreshCcw,
  Users,
  FileText,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Briefcase,
  ArrowUpCircle,
  Ban,
  CalendarRange,
  Hash,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { DataTable } from '@/components/common/DataTable';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageContainer } from '@/components/ui/PageContainer';
import { Modal } from '@/components/ui/Modal';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { StatsRow } from '@/components/ui/StatsRow';
import { Supplier, SupplierContract } from '@/types/crm.types';
import {
  useSuppliers,
  useCreateSupplier,
  useUpdateSupplier,
  useSetSupplierStatus,
  useContracts,
  useInitContract,
  useUpgradeContract,
  useCancelContract,
} from '@/hooks/useCRM';
import { SupplierForm } from '@/modules/crm/components/SupplierForm';
import { ContractForm, ContractFormValues } from '@/modules/crm/components/ContractForm';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';

// ── Safe date formatter (handles both createdAt and created_at) ──────────────
function fmtDate(d?: string | null) {
  if (!d) return '—';
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? '—' : dt.toLocaleDateString();
}

// ── Contract status badge ────────────────────────────────────────────────────
function ContractBadge({ status }: { status: SupplierContract['status'] }) {
  const map = {
    active: { label: 'Active', icon: CheckCircle2, cls: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' },
    expired: { label: 'Expired', icon: AlertTriangle, cls: 'bg-amber-500/10 text-amber-600 border-amber-500/20' },
    cancelled: { label: 'Cancelled', icon: XCircle, cls: 'bg-red-500/10 text-red-600 border-red-500/20' },
  };
  const cfg = map[status];
  const Icon = cfg.icon;
  return (
    <span className={cn('inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-lg border', cfg.cls)}>
      <Icon className="w-3 h-3" />
      {cfg.label}
    </span>
  );
}

// ── Cancel reason input ──────────────────────────────────────────────────────
function CancelContractPanel({
  onConfirm,
  onCancel,
  isLoading,
}: {
  onConfirm: (reason: string) => void;
  onCancel: () => void;
  isLoading: boolean;
}) {
  const [reason, setReason] = useState('');
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        The current active contract will be permanently cancelled. Please provide a reason.
      </p>
      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={3}
        placeholder="Reason for cancellation…"
        className="w-full p-3 rounded-xl border border-border/60 bg-muted/20 text-sm focus:outline-none focus:ring-2 focus:ring-destructive/20 resize-none"
      />
      <div className="flex justify-end gap-3 pt-2 border-t border-border/40">
        <Button variant="outline" onClick={onCancel} type="button">Back</Button>
        <Button
          variant="destructive"
          disabled={reason.trim().length < 3 || isLoading}
          onClick={() => onConfirm(reason.trim())}
          type="button"
          className="gap-2"
        >
          {isLoading ? 'Cancelling…' : 'Confirm Cancellation'}
        </Button>
      </div>
    </div>
  );
}

// ── Contract management panel (inside modal) ─────────────────────────────────
function ContractPanel({
  supplier,
  onClose,
}: {
  supplier: Supplier;
  onClose: () => void;
}) {
  type Panel = 'overview' | 'init' | 'upgrade' | 'cancel';
  const [panel, setPanel] = useState<Panel>('overview');

  const { data: contracts = [], isLoading } = useContracts({ supplier_uuid: supplier.uuid });
  const initContract = useInitContract(supplier.uuid);
  const upgradeContract = useUpgradeContract(supplier.uuid);
  const cancelContract = useCancelContract(supplier.uuid);

  const activeContract = contracts.find((c) => c.status === 'active');
  const history = contracts.filter((c) => c.status !== 'active');

  const handleContractSubmit = (data: ContractFormValues) => {
    const mutation = panel === 'init' ? initContract : upgradeContract;
    mutation.mutate(data, { onSuccess: () => setPanel('overview') });
  };

  const handleCancelConfirm = (reason: string) => {
    cancelContract.mutate(reason, { onSuccess: () => setPanel('overview') });
  };

  if (panel === 'init' || panel === 'upgrade') {
    return (
      <ContractForm
        mode={panel}
        onSubmit={handleContractSubmit}
        onCancel={() => setPanel('overview')}
        isLoading={initContract.isPending || upgradeContract.isPending}
      />
    );
  }

  if (panel === 'cancel') {
    return (
      <CancelContractPanel
        onConfirm={handleCancelConfirm}
        onCancel={() => setPanel('overview')}
        isLoading={cancelContract.isPending}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Active contract */}
      {isLoading ? (
        <div className="animate-pulse h-24 rounded-2xl bg-muted/40" />
      ) : activeContract ? (
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <ContractBadge status="active" />
            <span className="text-[10px] font-mono text-muted-foreground">
              {activeContract.contract_code} · v{activeContract.version}
            </span>
          </div>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CalendarRange className="w-3.5 h-3.5 text-emerald-600" />
                {fmtDate(activeContract.start_date)} — {fmtDate(activeContract.end_date)}
              </span>
          </div>
          <div className="flex gap-2 pt-1">
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-xs"
              onClick={() => setPanel('upgrade')}
            >
              <ArrowUpCircle className="w-3.5 h-3.5" />
              Upgrade Version
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-xs text-destructive hover:text-destructive"
              onClick={() => setPanel('cancel')}
            >
              <Ban className="w-3.5 h-3.5" />
              Cancel Contract
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border/60 p-6 text-center space-y-3">
          <FileText className="w-8 h-8 text-muted-foreground/40 mx-auto" />
          <p className="text-sm text-muted-foreground">No active contract found for this supplier.</p>
          <Button size="sm" onClick={() => setPanel('init')} className="gap-2 shadow-sm shadow-primary/20">
            <Plus className="w-4 h-4" />
            Initialize Contract
          </Button>
        </div>
      )}

      {/* Contract history */}
      {history.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">History</p>
          <div className="space-y-2">
            {history.map((c) => (
              <div
                key={c.uuid}
                className="flex items-center justify-between rounded-xl border border-border/40 px-4 py-2.5 bg-muted/20"
              >
                <div>
                  <p className="text-xs font-bold text-foreground">
                    {c.contract_code} · v{c.version}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {fmtDate(c.start_date)} — {fmtDate(c.end_date)}
                  </p>
                  {c.cancel_reason && (
                    <p className="text-[10px] text-red-500 mt-0.5">Reason: {c.cancel_reason}</p>
                  )}
                </div>
                <ContractBadge status={c.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex justify-end pt-2 border-t border-border/40">
        <Button variant="outline" onClick={onClose}>Close</Button>
      </div>
    </div>
  );
}

// ── Main page ────────────────────────────────────────────────────────────────
export default function SuppliersPage() {
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [contractSupplier, setContractSupplier] = useState<Supplier | null>(null);

  const { data: suppliers = [], isLoading, isRefetching, refetch } = useSuppliers();
  const createSupplier = useCreateSupplier();
  const updateSupplier = useUpdateSupplier();
  const setStatus = useSetSupplierStatus();

  const handleCreateOrUpdate = (data: any) => {
    if (editingSupplier) {
      updateSupplier.mutate(
        { uuid: editingSupplier.uuid, data },
        { onSuccess: () => { setIsSupplierModalOpen(false); setEditingSupplier(null); } },
      );
    } else {
      createSupplier.mutate(data, { onSuccess: () => setIsSupplierModalOpen(false) });
    }
  };

  const activeCount = suppliers.filter((s) => s.status === 'active').length;
  const withContractCount = suppliers.filter(
    (s) => (s.contracts ?? []).some((c) => c.status === 'active'),
  ).length;

  const columns: ColumnDef<Supplier>[] = [
    {
      accessorKey: 'name',
      header: 'Supplier',
      cell: ({ row }) => {
        const s = row.original;
        const activeContract = (s.contracts ?? []).find((c) => c.status === 'active');
        return (
          <div className="flex items-center gap-4">
            <div className="w-11 h-11 rounded-2xl bg-orange-500/10 flex items-center justify-center text-orange-600 border border-orange-500/20 shadow-sm shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-sm text-foreground leading-tight">{s.name}</p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[9px] font-mono font-black text-muted-foreground uppercase tracking-widest">
                  {s.supplier_code}
                </span>
                {activeContract && (
                  <span className="text-[9px] font-black uppercase tracking-widest bg-emerald-500/10 text-emerald-600 px-1.5 py-0.5 rounded border border-emerald-500/10 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-2.5 h-2.5" />
                    Contract Active
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: 'email',
      header: 'Contact',
      cell: ({ row }) => {
        const s = row.original;
        return (
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
              <Mail className="w-3.5 h-3.5 text-orange-500/60 shrink-0" />
              {s.email || '—'}
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
              <Phone className="w-3.5 h-3.5 text-orange-500/60 shrink-0" />
              {s.phone || '—'}
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const s = row.original;
        const isActive = s.status === 'active';
        return (
          <button
            onClick={() =>
              setStatus.mutate({ uuid: s.uuid, status: isActive ? 'inactive' : 'active' })
            }
            className={cn(
              'inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-xl border transition-colors cursor-pointer',
              isActive
                ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 hover:bg-emerald-500/20'
                : 'bg-muted/60 text-muted-foreground border-border/40 hover:bg-muted',
            )}
            title="Click to toggle status"
          >
            {isActive ? <ToggleRight className="w-3.5 h-3.5" /> : <ToggleLeft className="w-3.5 h-3.5" />}
            {s.status}
          </button>
        );
      },
    },
    {
      accessorKey: 'created_at',
      header: 'Onboarded',
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {fmtDate(row.original.createdAt ?? row.original.created_at)}
        </span>
      ),
    },
    {
      id: 'actions',
      header: () => <div className="text-right pr-4">Actions</div>,
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-2 pr-2">
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9 rounded-xl hover:text-primary transition-colors"
            title="Edit supplier"
            onClick={() => {
              setEditingSupplier(row.original);
              setIsSupplierModalOpen(true);
            }}
          >
            <Edit3 className="w-4 h-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9 rounded-xl hover:text-orange-600 transition-colors"
            title="Manage contracts"
            onClick={() => setContractSupplier(row.original)}
          >
            <Briefcase className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Supplier Management"
        description="Onboard supply chain partners, manage contracts, and track vendor relationships."
        actions={
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isRefetching}
              className="gap-2"
            >
              <RefreshCcw className={cn('w-3.5 h-3.5', isRefetching && 'animate-spin')} />
              Sync
            </Button>
            <Button
              onClick={() => { setEditingSupplier(null); setIsSupplierModalOpen(true); }}
              className="gap-2 shadow-lg shadow-primary/20"
            >
              <Plus className="w-4 h-4" />
              Onboard Supplier
            </Button>
          </div>
        }
      />

      <StatsRow
        stats={[
          {
            label: 'Total Partners',
            value: suppliers.length,
            icon: Building2,
            iconColor: 'text-orange-500',
            loading: isLoading,
          },
          {
            label: 'Active',
            value: activeCount,
            icon: Users,
            iconColor: 'text-emerald-500',
            loading: isLoading,
          },
          {
            label: 'With Contract',
            value: withContractCount,
            icon: FileText,
            iconColor: 'text-blue-500',
            loading: isLoading,
          },
          {
            label: 'No Contract',
            value: suppliers.length - withContractCount,
            icon: AlertTriangle,
            iconColor: 'text-amber-500',
            loading: isLoading,
          },
        ]}
      />

      <div className="space-y-4">
        {isLoading ? (
          <div className="glass-card rounded-3xl p-6 border-border/40">
            <SkeletonTable rows={8} cols={5} />
          </div>
        ) : (
          <DataTable columns={columns} data={suppliers} searchKey="name" />
        )}
      </div>

      {/* Onboard / Edit modal */}
      <Modal
        open={isSupplierModalOpen}
        onClose={() => { setIsSupplierModalOpen(false); setEditingSupplier(null); }}
        title={editingSupplier ? 'Update Supplier' : 'Onboard Supplier'}
        description={
          editingSupplier
            ? `Update details for ${editingSupplier.name}.`
            : 'Register a new supply chain partner. A unique supplier code will be auto-generated.'
        }
        size="md"
      >
        <SupplierForm
          initialData={editingSupplier}
          onSubmit={handleCreateOrUpdate}
          onCancel={() => { setIsSupplierModalOpen(false); setEditingSupplier(null); }}
          isLoading={createSupplier.isPending || updateSupplier.isPending}
        />
      </Modal>

      {/* Contract management modal */}
      <Modal
        open={!!contractSupplier}
        onClose={() => setContractSupplier(null)}
        title={`Contracts — ${contractSupplier?.name ?? ''}`}
        description={`Manage contract versions and lifecycle for ${contractSupplier?.supplier_code ?? ''}.`}
        size="md"
      >
        {contractSupplier && (
          <ContractPanel
            supplier={contractSupplier}
            onClose={() => setContractSupplier(null)}
          />
        )}
      </Modal>
    </PageContainer>
  );
}
