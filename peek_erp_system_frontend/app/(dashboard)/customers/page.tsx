'use client';

import { useState } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import {
  Plus,
  Edit3,
  Trash2,
  Mail,
  Phone,
  Star,
  TrendingUp,
  RefreshCcw,
  Loader2,
  Users,
  Award,
  Hash,
} from 'lucide-react';
import { DataTable } from '@/components/common/DataTable';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageContainer } from '@/components/ui/PageContainer';
import { Modal } from '@/components/ui/Modal';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { StatsRow } from '@/components/ui/StatsRow';
import { Customer } from '@/types/crm.types';
import { useCustomers, useCreateCustomer, useUpdateCustomer } from '@/hooks/useCRM';
import { CustomerForm } from '@/modules/crm/components/CustomerForm';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';

export default function CustomersPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);

  const { data: customers = [], isLoading, isRefetching, refetch } = useCustomers();
  const createCustomer = useCreateCustomer();
  const updateCustomer = useUpdateCustomer();

  const handleCreateOrUpdate = (data: any) => {
    if (editingCustomer) {
      updateCustomer.mutate(
        { uuid: editingCustomer.uuid, data },
        {
          onSuccess: () => {
            setIsModalOpen(false);
            setEditingCustomer(null);
          },
        },
      );
    } else {
      createCustomer.mutate(data, {
        onSuccess: () => setIsModalOpen(false),
      });
    }
  };

  const handleEdit = (customer: Customer) => {
    setEditingCustomer(customer);
    setIsModalOpen(true);
  };

  const handleOpenCreate = () => {
    setEditingCustomer(null);
    setIsModalOpen(true);
  };

  const totalPoints = customers.reduce(
    (sum, c) => sum + (c.loyalty?.points_balance ?? 0),
    0,
  );
  const avgPoints =
    customers.length > 0 ? Math.round(totalPoints / customers.length) : 0;

  const columns: ColumnDef<Customer>[] = [
    {
      accessorKey: 'name',
      header: 'Customer',
      cell: ({ row }) => {
        const c = row.original;
        return (
          <div className="flex items-center gap-4">
            <div className="w-11 h-11 rounded-2xl bg-primary/10 flex items-center justify-center text-primary font-bold border border-primary/20 shadow-sm text-sm shrink-0">
              {c.name[0].toUpperCase()}
            </div>
            <div>
              <p className="font-bold text-sm text-foreground leading-tight">{c.name}</p>
              <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground font-mono">
                {c.customer_code}
              </span>
              {c.badge && (
                <span className="ml-2 text-[9px] font-black uppercase tracking-widest bg-amber-500/10 text-amber-600 px-1.5 py-0.5 rounded border border-amber-500/10 inline-flex items-center gap-1">
                  <Star className="w-2.5 h-2.5 fill-current" />
                  {c.badge}
                </span>
              )}
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: 'email',
      header: 'Contact',
      cell: ({ row }) => {
        const c = row.original;
        return (
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
              <Mail className="w-3.5 h-3.5 text-primary/60 shrink-0" />
              {c.email || '—'}
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
              <Phone className="w-3.5 h-3.5 text-primary/60 shrink-0" />
              {c.phone || '—'}
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: 'loyalty',
      header: 'Loyalty Points',
      cell: ({ row }) => {
        const pts = row.original.loyalty?.points_balance ?? 0;
        const redeemed = row.original.loyalty?.redeemed_points ?? 0;
        return (
          <div className="flex flex-col gap-0.5">
            <span className="px-2.5 py-1 rounded-xl bg-muted/60 text-[11px] font-black border border-border/60 shadow-sm w-fit">
              {pts.toLocaleString()} PTS
            </span>
            <span className="text-[10px] text-muted-foreground font-medium">
              {redeemed.toLocaleString()} redeemed
            </span>
          </div>
        );
      },
    },
    {
      accessorKey: 'address',
      header: 'Address',
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground truncate max-w-[180px] block">
          {row.original.address || '—'}
        </span>
      ),
    },
    {
      accessorKey: 'created_at',
      header: 'Registered',
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {new Date(row.original.created_at).toLocaleDateString()}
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
            onClick={() => handleEdit(row.original)}
          >
            <Edit3 className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Customer Directory"
        description="Unified CRM center for managing customer accounts and rewarding loyalty."
        actions={
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              className="gap-2"
              disabled={isRefetching}
            >
              <RefreshCcw className={cn('w-3.5 h-3.5', isRefetching && 'animate-spin')} />
              Sync
            </Button>
            <Button onClick={handleOpenCreate} className="gap-2 shadow-lg shadow-primary/20">
              <Plus className="w-4 h-4" />
              Register Customer
            </Button>
          </div>
        }
      />

      <StatsRow
        stats={[
          {
            label: 'Registered',
            value: customers.length,
            icon: Users,
            iconColor: 'text-primary',
            loading: isLoading,
          },
          {
            label: 'Avg. Points',
            value: avgPoints,
            icon: Star,
            iconColor: 'text-yellow-500',
            suffix: ' pts',
            loading: isLoading,
          },
          {
            label: 'Total Points Issued',
            value: totalPoints.toLocaleString(),
            icon: Award,
            iconColor: 'text-amber-500',
            loading: isLoading,
          },
          {
            label: 'Total Redeemed',
            value: customers
              .reduce((s, c) => s + (c.loyalty?.redeemed_points ?? 0), 0)
              .toLocaleString(),
            icon: TrendingUp,
            iconColor: 'text-emerald-500',
            loading: isLoading,
          },
        ]}
      />

      <div className="space-y-4">
        {isLoading ? (
          <div className="glass-card rounded-3xl p-6 border-border/40">
            <SkeletonTable rows={8} cols={6} />
          </div>
        ) : (
          <DataTable columns={columns} data={customers} searchKey="name" />
        )}
      </div>

      <Modal
        open={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingCustomer(null);
        }}
        title={editingCustomer ? 'Update Profile' : 'Register Customer'}
        description={
          editingCustomer
            ? `Update account details for ${editingCustomer.name}.`
            : 'Onboard a new customer to your CRM. A unique customer code will be auto-generated.'
        }
        size="md"
      >
        <CustomerForm
          initialData={editingCustomer}
          onSubmit={handleCreateOrUpdate}
          onCancel={() => {
            setIsModalOpen(false);
            setEditingCustomer(null);
          }}
          isLoading={createCustomer.isPending || updateCustomer.isPending}
        />
      </Modal>
    </PageContainer>
  );
}
