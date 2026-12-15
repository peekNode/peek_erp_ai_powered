import { useMemo } from 'react';
import { useAuthStore } from '@/store/authStore';
import { useBusinessStore } from '@/store/business.store';
import { useEffectiveSettings } from '@/hooks/useSettings';
import type { PrintContext } from '@/utils/printDocument';

/** Everything the printed papers need: who we are, and what the business chose in Settings → Printing. */
export function usePrintContext() {
  const { activeBusiness, activeBranch } = useBusinessStore();
  const { user } = useAuthStore();
  const { data: settings } = useEffectiveSettings(activeBusiness?.uuid, activeBranch?.uuid);

  return useMemo(() => {
    const values = Object.fromEntries(
      ((settings ?? []) as { key: string; value: string | null }[]).map((s) => [s.key, s.value]),
    );
    const place = activeBranch?.address ? activeBranch : activeBusiness;
    const ctx: PrintContext = {
      businessName: activeBusiness?.name,
      branchName: activeBranch?.name,
      staffName: `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() || undefined,
      address: [place?.address, place?.city].filter(Boolean).join(', ') || undefined,
      phone: activeBranch?.phone || activeBusiness?.phone,
      email: activeBusiness?.email,
      taxId: activeBusiness?.taxId,
      currency: values.currency_symbol ?? undefined,
      footer: values.receipt_footer_text ?? undefined,
      billPaper: values.bill_paper_size === 'A4' ? 'A4' : '80mm',
      quotationPaper: values.quotation_paper_size === '80mm' ? '80mm' : 'A4',
      signature: {
        enabled: values.quotation_sign_enabled !== 'false',
        name: values.quotation_signatory_name ?? '',
        title: values.quotation_signatory_title ?? '',
        image: values.quotation_signature_image ?? '',
      },
    };
    return {
      ctx,
      quotationValidDays: Number(values.quotation_valid_days) || 14,
      quotationTerms: values.quotation_terms ?? '',
    };
  }, [settings, activeBusiness, activeBranch, user]);
}
