'use client';

import { useMemo, useState } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { 
  CreditCard, 
  Check, 
  Zap, 
  ShieldCheck, 
  Clock, 
  History, 
  Download, 
  Plus, 
  Search, 
  Filter, 
  MoreHorizontal,
  ChevronRight,
  TrendingUp,
  Receipt,
  PieChart
} from 'lucide-react';
import { DataTable } from '@/components/common/DataTable';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { AccessDenied } from '@/components/ui/AccessDenied';
import { userService } from '@/services/user.service';
import { useBusinessStore } from '@/store/business.store';
import {
  adminApproveBankTransfer,
  adminListBankTransfers,
  adminOpenBankTransferReceipt,
  adminRejectBankTransfer,
  createStripeCheckoutSession,
  createSubscriptionPlan,
  deleteSubscriptionPlan,
  getActiveSubscription,
  listPayments,
  listSubscriptionPlans,
  submitBankTransfer,
  updateSubscriptionPlan,
  type SubscriptionPlan,
} from '@/services/subscription.service';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { useMutation, useQueryClient } from '@tanstack/react-query';

function formatMoney(amount: string | number, currency: string) {
  const n = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(n)) return `${currency} ${amount}`;
  return `${currency} ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function SubscriptionsPage() {
  const { isSuperAdmin, isAdmin, isOwner } = useAuth();
  // Plans and payments are only served to owners and platform admins
  const canManageBilling = isSuperAdmin || isAdmin || isOwner;
  const [activeTab, setActiveTab] = useState<'plan' | 'billing' | 'usage' | 'review' | 'plan_admin'>('plan');
  const { activeBusiness, availableBranches } = useBusinessStore();
  const currency = activeBusiness?.defaultCurrency || 'LKR';
  const businessId = activeBusiness?.uuid || '';

  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);
  const [payMethod, setPayMethod] = useState<'card' | 'bank_transfer'>('card');
  const [submitting, setSubmitting] = useState(false);

  const qc = useQueryClient();
  const [adminFormOpen, setAdminFormOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [adminForm, setAdminForm] = useState({
    name: '',
    description: '',
    price: '0',
    plan_type: 'paid' as 'free' | 'trial' | 'paid' | 'enterprise',
    billing_cycle: 'monthly' as 'monthly' | 'yearly' | 'custom',
    trial_days: '0',
    grace_period_days: '0',
    is_active: true,
    is_public: true,
    version: '1',
  });

  const plansQ = useQuery({
    queryKey: ['subscription_plans'],
    queryFn: listSubscriptionPlans,
    enabled: canManageBilling,
  });

  const activeQ = useQuery({
    queryKey: ['active_subscription', businessId],
    queryFn: () => getActiveSubscription(businessId),
    enabled: canManageBilling && Boolean(businessId),
    retry: false,
  });
  const active = activeQ.data ?? null;
  const planName = (uuid?: string) => (plansQ.data || []).find((p) => p.uuid === uuid)?.name;
  const activePlanName = active?.plan?.name ?? planName(active?.subscription_plan_uuid);
  const yearlyPlan = (plansQ.data || []).find((p) => p.billing_cycle === 'yearly');

  const teamQ = useQuery({
    queryKey: ['users', 'usage', businessId],
    queryFn: () => userService.getUsers(),
    enabled: canManageBilling && activeTab === 'usage',
  });

  const createPlanM = useMutation({
    mutationFn: () =>
      createSubscriptionPlan({
        name: adminForm.name.trim(),
        description: adminForm.description.trim() || undefined,
        price: Number(adminForm.price || 0),
        plan_type: adminForm.plan_type,
        billing_cycle: adminForm.billing_cycle,
        trial_days: Number(adminForm.trial_days || 0),
        grace_period_days: Number(adminForm.grace_period_days || 0),
        is_active: adminForm.is_active,
        is_public: adminForm.is_public,
        version: Number(adminForm.version || 1),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['subscription_plans'] });
      setAdminFormOpen(false);
    },
  });

  const updatePlanM = useMutation({
    mutationFn: () => {
      if (!editingPlan) throw new Error('No plan selected');
      return updateSubscriptionPlan(editingPlan.uuid, {
        name: adminForm.name.trim(),
        description: adminForm.description.trim() || null,
        price: Number(adminForm.price || 0),
        plan_type: adminForm.plan_type,
        billing_cycle: adminForm.billing_cycle,
        trial_days: Number(adminForm.trial_days || 0),
        grace_period_days: Number(adminForm.grace_period_days || 0),
        is_active: adminForm.is_active,
        is_public: adminForm.is_public,
        version: Number(adminForm.version || 1),
      });
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['subscription_plans'] });
      setAdminFormOpen(false);
      setEditingPlan(null);
    },
  });

  const deletePlanM = useMutation({
    mutationFn: (uuid: string) => deleteSubscriptionPlan(uuid),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['subscription_plans'] });
    },
  });

  const paymentsQ = useQuery({
    queryKey: ['payments', businessId],
    queryFn: () => listPayments(businessId),
    enabled: canManageBilling && Boolean(businessId),
  });

  const bankTransfersQ = useQuery({
    queryKey: ['bank_transfers', 'pending_review'],
    queryFn: () => adminListBankTransfers('pending_review'),
    enabled: isSuperAdmin,
  });

  const invoiceColumns: ColumnDef<any>[] = useMemo(() => [
    {
      accessorKey: 'date',
      header: 'Billing Date',
      cell: ({ row }) => (
        <div className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
          <Calendar className="w-3.5 h-3.5 opacity-50" />
          {new Date(row.getValue('date')).toLocaleDateString()}
        </div>
      ),
    },
    {
      accessorKey: 'plan',
      header: 'Plan / License',
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-primary" />
          <span className="font-bold tracking-tight text-sm">{row.getValue('plan')}</span>
        </div>
      ),
    },
    {
      accessorKey: 'method',
      header: 'Payment Method',
      cell: ({ row }) => (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <CreditCard className="w-3.5 h-3.5 opacity-70" />
          {row.getValue('method')}
        </div>
      ),
    },
    {
      accessorKey: 'amount',
      header: 'Total Paid',
      cell: ({ row }) => <span className="font-bold text-foreground">{row.getValue('amount')}</span>,
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-500 text-[10px] font-black border border-emerald-500/10">
          {row.getValue('status')}
        </span>
      ),
    },
  ], []);

  const billingRows = useMemo(() => {
    const payments = paymentsQ.data?.payments || [];
    return payments.map((p) => ({
      id: p.uuid,
      date: p.payment_date,
      plan: p.subscription_uuid === active?.uuid ? (activePlanName ?? 'Subscription') : 'Subscription',
      method: p.payment_method === 'bank_transfer' ? 'Bank Transfer' : 'Card',
      amount: formatMoney(p.amount, currency),
      status: String(p.payment_status || '').toUpperCase(),
    }));
  }, [paymentsQ.data, active?.uuid, activePlanName, currency]);

  async function onStartPayment() {
    if (!businessId || !selectedPlan) return;
    setSubmitting(true);
    try {
      if (payMethod === 'card') {
        const session = await createStripeCheckoutSession({
          business_id: businessId,
          subscription_plan_uuid: selectedPlan.uuid,
          currency_code: currency,
          success_url: `${window.location.origin}/subscriptions?status=success`,
          cancel_url: `${window.location.origin}/subscriptions?status=cancel`,
        });
        window.location.href = session.url;
      } else {
        const receiptInput = document.getElementById('bank_receipt') as HTMLInputElement | null;
        const file = receiptInput?.files?.[0];
        if (!file) return;
        const form = new FormData();
        form.append('business_id', businessId);
        form.append('subscription_plan_uuid', selectedPlan.uuid);
        form.append('amount', String(selectedPlan.price));
        form.append('payer_name', (document.getElementById('payer_name') as HTMLInputElement | null)?.value || '');
        form.append('bank_reference', (document.getElementById('bank_reference') as HTMLInputElement | null)?.value || '');
        form.append('receipt', file);
        await submitBankTransfer(form);
        paymentsQ.refetch();
        setActiveTab('billing');
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (!canManageBilling) return <AccessDenied requiredRoles={['OWNER']} />;

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-12">
      {/* 🏔️ Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-muted-foreground mb-1">
            <CreditCard className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-widest">SaaS Billing</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Subscription & Payments</h1>
          <p className="text-muted-foreground mt-1">Manage your platform license, billing history, and resource usage thresholds.</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setActiveTab('billing')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-muted/50 rounded-xl text-sm font-semibold hover:bg-muted transition-all border border-border/50">
            <History className="w-4 h-4" />
            Billing Logs
          </button>
          <button
            onClick={() => setActiveTab('plan')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary rounded-xl text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 hover:scale-[1.02]"
          >
            <Zap className="w-4 h-4 fill-current" />
            Upgrade Plan
          </button>
        </div>
      </div>

      {/* 📑 Master Content Navigation */}
      <div className="flex gap-1 p-1 bg-muted/40 rounded-3xl border border-border/50 w-fit">
          {[
            { id: 'plan', label: 'Current Plan', icon: Zap },
            { id: 'billing', label: 'Billing History', icon: Receipt },
            { id: 'usage', label: 'Usage Metrics', icon: PieChart },
            ...(isSuperAdmin ? [{ id: 'review', label: 'Bank Transfers', icon: Clock }] : []),
            ...(isSuperAdmin ? [{ id: 'plan_admin', label: 'Plan Management', icon: Settings }] : []),
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "flex items-center gap-2 py-2 px-6 rounded-2xl text-xs font-bold transition-all",
                activeTab === tab.id ? "bg-background text-foreground shadow-sm border border-border/50" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
      </div>

      {/* 📄 Dynamic Content Loader */}
      <div className="space-y-8">
        {activeTab === 'plan' ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch">
             {/* 🏙️ Plan Details Card */}
             <div className="lg:col-span-2 p-10 rounded-[2.5rem] bg-indigo-600 text-white shadow-2xl shadow-indigo-600/20 relative overflow-hidden group">
                 <div className="relative z-10 flex flex-col h-full justify-between gap-12">
                    <div className="flex items-start justify-between">
                        <div className="space-y-4">
                            <div className="px-4 py-1.5 bg-white/20 rounded-xl inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] backdrop-blur-md border border-white/10">
                                <ShieldCheck className="w-4 h-4" />
                                {active ? `${active.status} licence` : 'No active licence'}
                            </div>
                            <h2 className="text-5xl font-black italic tracking-tighter">{activePlanName ?? 'Choose a plan'}</h2>
                            <p className="text-sm opacity-80 font-medium max-w-sm">
                              {active
                                ? `${formatMoney(active.price_at_subscription, active.currency_code || currency)} per ${active.plan?.billing_cycle === 'yearly' ? 'year' : 'month'}${active.next_billing_date ? ` · next billing ${new Date(active.next_billing_date).toLocaleDateString()}` : ''}. Pick another plan below to change it.`
                                : 'Pick a plan and complete payment via card (instant) or bank transfer (manual approval).'}
                            </p>
                        </div>
                        <div className="p-4 bg-white/10 rounded-[2rem] backdrop-blur-xl border border-white/10 group-hover:rotate-12 transition-all">
                             <Zap className="w-12 h-12 fill-current" />
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-8 border-t border-white/10">
                         {(plansQ.data || []).slice(0, 4).map((p) => (
                           <button
                             key={p.uuid}
                             onClick={() => setSelectedPlan(p)}
                             className={cn(
                               'text-left space-y-1 p-3 rounded-2xl border border-white/10 hover:bg-white/10 transition-all',
                               selectedPlan?.uuid === p.uuid ? 'bg-white/15' : 'bg-white/5'
                             )}
                           >
                             <p className="text-[9px] font-bold uppercase tracking-widest opacity-60">{p.billing_cycle}</p>
                             <p className="text-lg font-black tracking-tight">{p.name}</p>
                             <p className="text-xs opacity-75">{formatMoney(p.price, currency)}</p>
                           </button>
                         ))}
                    </div>
                 </div>
                 {/* Design details */}
                 <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] bg-white/5 rounded-full blur-[80px]" />
                 <div className="absolute bottom-[-10%] left-[-20%] w-[50%] h-[50%] bg-indigo-400/20 rounded-full blur-[100px]" />
                 <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full opacity-[0.03] pointer-events-none" 
                      style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, white 1px, transparent 0)', backgroundSize: '32px 32px' }} />
             </div>

             {/* 🏙️ Payment Method Card */}
             <div className="glass-card p-10 rounded-[2.5rem] border-border/40 shadow-sm flex flex-col justify-between group hover:border-primary/20 transition-all">
                 <div className="space-y-6">
                    <h3 className="text-xl font-black tracking-tight">Payment</h3>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setPayMethod('card')}
                        className={cn(
                          'px-4 py-2 rounded-2xl text-xs font-bold border',
                          payMethod === 'card'
                            ? 'bg-primary text-primary-foreground border-primary/20'
                            : 'bg-muted/40 text-muted-foreground border-border/50'
                        )}
                      >
                        Card
                      </button>
                      <button
                        onClick={() => setPayMethod('bank_transfer')}
                        className={cn(
                          'px-4 py-2 rounded-2xl text-xs font-bold border',
                          payMethod === 'bank_transfer'
                            ? 'bg-primary text-primary-foreground border-primary/20'
                            : 'bg-muted/40 text-muted-foreground border-border/50'
                        )}
                      >
                        Bank Transfer
                      </button>
                    </div>
                    <div className="p-6 bg-muted/40 rounded-3xl border border-border/50 relative overflow-hidden group">
                        {payMethod === 'card' ? (
                          <>
                            <div className="flex items-center justify-between mb-4">
                              <CreditCard className="w-8 h-8 text-muted-foreground" />
                              <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-50">Stripe</span>
                            </div>
                            <p className="text-xs text-muted-foreground font-semibold">
                              You’ll be redirected to Stripe Checkout. Subscription activates automatically on success.
                            </p>
                          </>
                        ) : (
                          <div className="space-y-3">
                            <p className="text-xs text-muted-foreground font-semibold">
                              Upload your bank transfer receipt. Super Admin will approve/reject.
                            </p>
                            <input id="payer_name" placeholder="Payer name" className="w-full px-3 py-2 rounded-xl bg-background border border-border/50 text-sm" />
                            <input id="bank_reference" placeholder="Bank reference" className="w-full px-3 py-2 rounded-xl bg-background border border-border/50 text-sm" />
                            <input id="bank_receipt" type="file" className="w-full text-xs" />
                          </div>
                        )}
                        <div className="absolute top-0 right-0 h-full w-2 bg-primary/20 translate-x-1 group-hover:translate-x-0 transition-all" />
                    </div>
                 </div>
                 <button
                   disabled={!selectedPlan || !businessId || submitting}
                   onClick={onStartPayment}
                   className="w-full py-4 px-6 rounded-2xl bg-muted/50 border border-border/50 text-sm font-bold hover:bg-muted transition-all flex items-center justify-center gap-2 mt-8 disabled:opacity-50"
                 >
                     <Settings className="w-4 h-4" />
                     {submitting ? 'Processing…' : 'Continue'}
                 </button>
             </div>
          </div>
        ) : activeTab === 'billing' ? (
          <div className="space-y-4">
             <div className="flex items-center justify-between px-4">
                <h3 className="text-lg font-black tracking-tight">Recent Invoices</h3>
             </div>
             <DataTable columns={invoiceColumns} data={billingRows} />
          </div>
        ) : activeTab === 'review' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between px-4">
              <h3 className="text-lg font-black tracking-tight">Pending Bank Transfers</h3>
            </div>
            <div className="glass-card p-6 rounded-3xl border border-border/50 space-y-3">
              {(bankTransfersQ.data || []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No pending submissions.</p>
              ) : (
                <div className="space-y-3">
                  {(bankTransfersQ.data || []).map((p) => (
                    <div key={p.uuid} className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-2xl border border-border/50 bg-muted/20">
                      <div className="space-y-1">
                        <p className="text-sm font-bold">{p.payer_name || '—'} <span className="text-muted-foreground font-semibold">({p.bank_reference || 'no ref'})</span></p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(p.payment_date).toLocaleString()} • {formatMoney(p.amount, currency)}
                        </p>
                        {p.receipt_url ? (
                          <button
                            onClick={() => adminOpenBankTransferReceipt(p.uuid).catch(() => toast.error('Could not open the receipt'))}
                            className="text-xs font-bold text-primary underline"
                          >
                            View receipt
                          </button>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={async () => {
                            await adminApproveBankTransfer(p.uuid);
                            bankTransfersQ.refetch();
                          }}
                          className="px-4 py-2 rounded-2xl bg-emerald-600 text-white text-xs font-black hover:bg-emerald-700"
                        >
                          Approve
                        </button>
                        <button
                          onClick={async () => {
                            const note = window.prompt('Rejection note (optional)') || undefined;
                            await adminRejectBankTransfer(p.uuid, note);
                            bankTransfersQ.refetch();
                          }}
                          className="px-4 py-2 rounded-2xl bg-rose-600 text-white text-xs font-black hover:bg-rose-700"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : activeTab === 'plan_admin' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between px-4">
              <h3 className="text-lg font-black tracking-tight">Subscription Plans</h3>
              <button
                onClick={() => {
                  setEditingPlan(null);
                  setAdminForm({
                    name: '',
                    description: '',
                    price: '0',
                    plan_type: 'paid',
                    billing_cycle: 'monthly',
                    trial_days: '0',
                    grace_period_days: '0',
                    is_active: true,
                    is_public: true,
                    version: '1',
                  });
                  setAdminFormOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-primary text-primary-foreground text-xs font-black hover:bg-primary/90"
              >
                <Plus className="w-4 h-4" /> New Plan
              </button>
            </div>

            <div className="glass-card p-6 rounded-3xl border border-border/50 space-y-3">
              {(plansQ.data || []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No plans found.</p>
              ) : (
                <div className="space-y-3">
                  {(plansQ.data || []).map((p) => (
                    <div
                      key={p.uuid}
                      className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-2xl border border-border/50 bg-muted/20"
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-black">
                          {p.name}{' '}
                          <span className="text-[10px] font-bold text-muted-foreground">
                            v{p.version ?? 1} • {p.plan_type ?? 'paid'} • {p.billing_cycle}
                          </span>
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {String(p.price)} • {p.is_active ? 'active' : 'inactive'} • {p.is_public ? 'public' : 'private'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            setEditingPlan(p);
                            setAdminForm({
                              name: p.name || '',
                              description: p.description || '',
                              price: String(p.price ?? 0),
                              plan_type: (p.plan_type ?? 'paid') as any,
                              billing_cycle: p.billing_cycle,
                              trial_days: String(p.trial_days ?? 0),
                              grace_period_days: String(p.grace_period_days ?? 0),
                              is_active: Boolean(p.is_active),
                              is_public: Boolean(p.is_public ?? true),
                              version: String(p.version ?? 1),
                            });
                            setAdminFormOpen(true);
                          }}
                          className="px-4 py-2 rounded-2xl bg-muted/50 border border-border/50 text-xs font-black hover:bg-muted"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => {
                            if (!confirm(`Delete "${p.name}"?`)) return;
                            deletePlanM.mutate(p.uuid);
                          }}
                          className="px-4 py-2 rounded-2xl bg-rose-600 text-white text-xs font-black hover:bg-rose-700"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {adminFormOpen && (
              <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="w-full max-w-2xl rounded-3xl bg-background border border-border/60 shadow-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-lg font-black tracking-tight">
                      {editingPlan ? 'Edit Plan' : 'Create Plan'}
                    </h4>
                    <button
                      onClick={() => {
                        setAdminFormOpen(false);
                        setEditingPlan(null);
                      }}
                      className="px-3 py-2 rounded-xl bg-muted/50 border border-border/50 text-xs font-black"
                    >
                      Close
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <input
                      value={adminForm.name}
                      onChange={(e) => setAdminForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder="Plan name"
                      className="h-10 px-3 rounded-2xl border border-border/60 bg-background text-sm font-semibold"
                    />
                    <input
                      value={adminForm.price}
                      onChange={(e) => setAdminForm((f) => ({ ...f, price: e.target.value }))}
                      placeholder="Price"
                      className="h-10 px-3 rounded-2xl border border-border/60 bg-background text-sm font-semibold"
                    />
                    <select
                      value={adminForm.plan_type}
                      onChange={(e) => setAdminForm((f) => ({ ...f, plan_type: e.target.value as any }))}
                      className="h-10 px-3 rounded-2xl border border-border/60 bg-background text-sm font-semibold"
                    >
                      <option value="free">free</option>
                      <option value="trial">trial</option>
                      <option value="paid">paid</option>
                      <option value="enterprise">enterprise</option>
                    </select>
                    <select
                      value={adminForm.billing_cycle}
                      onChange={(e) => setAdminForm((f) => ({ ...f, billing_cycle: e.target.value as any }))}
                      className="h-10 px-3 rounded-2xl border border-border/60 bg-background text-sm font-semibold"
                    >
                      <option value="monthly">monthly</option>
                      <option value="yearly">yearly</option>
                      <option value="custom">custom</option>
                    </select>
                    <input
                      value={adminForm.trial_days}
                      onChange={(e) => setAdminForm((f) => ({ ...f, trial_days: e.target.value }))}
                      placeholder="Trial days"
                      className="h-10 px-3 rounded-2xl border border-border/60 bg-background text-sm font-semibold"
                    />
                    <input
                      value={adminForm.grace_period_days}
                      onChange={(e) => setAdminForm((f) => ({ ...f, grace_period_days: e.target.value }))}
                      placeholder="Grace period days"
                      className="h-10 px-3 rounded-2xl border border-border/60 bg-background text-sm font-semibold"
                    />
                    <input
                      value={adminForm.version}
                      onChange={(e) => setAdminForm((f) => ({ ...f, version: e.target.value }))}
                      placeholder="Version"
                      className="h-10 px-3 rounded-2xl border border-border/60 bg-background text-sm font-semibold"
                    />
                    <div className="flex items-center gap-3">
                      <label className="text-xs font-bold text-muted-foreground">Active</label>
                      <input
                        type="checkbox"
                        checked={adminForm.is_active}
                        onChange={(e) => setAdminForm((f) => ({ ...f, is_active: e.target.checked }))}
                      />
                      <label className="text-xs font-bold text-muted-foreground ml-4">Public</label>
                      <input
                        type="checkbox"
                        checked={adminForm.is_public}
                        onChange={(e) => setAdminForm((f) => ({ ...f, is_public: e.target.checked }))}
                      />
                    </div>
                    <textarea
                      value={adminForm.description}
                      onChange={(e) => setAdminForm((f) => ({ ...f, description: e.target.value }))}
                      placeholder="Description"
                      className="md:col-span-2 min-h-[90px] p-3 rounded-2xl border border-border/60 bg-background text-sm"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      onClick={() => setAdminFormOpen(false)}
                      className="px-4 py-2 rounded-2xl bg-muted/50 border border-border/50 text-xs font-black"
                    >
                      Cancel
                    </button>
                    <button
                      disabled={
                        !adminForm.name.trim() ||
                        createPlanM.isPending ||
                        updatePlanM.isPending
                      }
                      onClick={() => {
                        if (editingPlan) updatePlanM.mutate();
                        else createPlanM.mutate();
                      }}
                      className="px-4 py-2 rounded-2xl bg-primary text-primary-foreground text-xs font-black disabled:opacity-50"
                    >
                      {editingPlan ? 'Save' : 'Create'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {[
              { label: 'Branches', used: availableBranches.length, max: active?.plan?.max_branches },
              { label: 'Team members', used: teamQ.data?.length ?? 0, max: active?.plan?.max_users },
              { label: 'Payments made', used: (paymentsQ.data?.payments || []).filter((p) => p.payment_status === 'succeeded').length, max: undefined },
            ].map((u) => (
              <div key={u.label} className="glass-card p-8 rounded-[2rem] border border-border/50">
                <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{u.label}</p>
                <p className="text-3xl font-black tracking-tight mt-2">
                  {u.used}
                  {u.max ? <span className="text-base text-muted-foreground font-semibold"> of {u.max}</span> : null}
                </p>
                {u.max ? (
                  <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden mt-4">
                    <div className="h-full bg-indigo-500" style={{ width: `${Math.min(100, (u.used / u.max) * 100)}%` }} />
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}

        {/* 🏔️ Yearly plan */}
        {yearlyPlan && yearlyPlan.uuid !== active?.subscription_plan_uuid && (
        <div className="p-8 rounded-[2.5rem] bg-gradient-to-br from-emerald-600/10 via-emerald-600/5 to-transparent border border-emerald-500/20 flex flex-col md:flex-row items-center justify-between gap-8 relative overflow-hidden group">
             <div className="space-y-4 relative z-10">
                <h3 className="text-2xl font-black tracking-tight text-emerald-500">Switch to yearly billing</h3>
                <p className="text-sm font-medium opacity-80 max-w-lg">{yearlyPlan.name} plan: {formatMoney(yearlyPlan.price, currency)} per year. {yearlyPlan.description}</p>
             </div>
             <button
               onClick={() => { setSelectedPlan(yearlyPlan); setActiveTab('plan'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
               className="px-8 py-4 bg-emerald-500 text-white rounded-2xl text-sm font-black hover:bg-emerald-600 transition-all shadow-xl shadow-emerald-500/20 relative z-10 flex items-center gap-2 group-hover:scale-105">
                 Choose {yearlyPlan.name}
                 <ChevronRight className="w-4 h-4" />
             </button>
             <div className="absolute right-[-4rem] bottom-[-4rem] w-64 h-64 bg-emerald-500/5 rounded-full blur-[80px]" />
        </div>
        )}
      </div>
    </div>
  );
}

import { Calendar, Settings } from 'lucide-react';
