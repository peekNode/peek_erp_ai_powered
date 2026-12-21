import { useMemo } from 'react';
import { useAuthStore } from '@/store/authStore';
import { useBusinessStore } from '@/store/business.store';
import { useEffectiveSettings } from '@/hooks/useSettings';

/**
 * Who may give how much discount. The server checks the same rule on every sale; this copy only
 * lets the till say so before the bill is sent.
 *  - nobody sells below the cost (buying) price
 *  - the owner may go down to the cost price
 *  - others: at most the staff discount % of the profit (list price − cost), and not under the
 *    batch's minimum price
 * e.g. list 1000, cost 800: profit 200; staff at 5 % may give 10, the owner all 200, with a
 * warning once the discount passes half the profit (OWNER_WARN_SHARE).
 */

/** The owner is warned once a discount takes more than this share of the profit */
export const OWNER_WARN_SHARE = 0.5;
export interface PricingRules {
  isOwner: boolean;
  allowDiscounts: boolean;
  staffPct: number;
}

export function lowestPrice(
  { listPrice, cost, minPrice }: { listPrice: number; cost: number; minPrice?: number },
  rules: PricingRules,
  asOwner = rules.isOwner,
): { floor: number; reason: 'cost' | 'minimum' | 'staff' } {
  const c = Math.max(0, Number(cost) || 0);
  if (asOwner) return { floor: c, reason: 'cost' };
  const list = Math.max(0, Number(listPrice) || 0);
  const profit = Math.max(0, list - c);
  const share = Math.min(100, Math.max(0, rules.staffPct)) / 100;
  const byPct = rules.allowDiscounts ? Math.round((list - profit * share) * 100) / 100 : list;
  const options = [
    { floor: c, reason: 'cost' as const },
    { floor: Math.max(0, Number(minPrice) || 0), reason: 'minimum' as const },
    { floor: byPct, reason: 'staff' as const },
  ];
  return options.reduce((a, b) => (b.floor > a.floor ? b : a));
}

/**
 * What the till should say about a price: an error when it may not be given, or (for the owner)
 * a warning when little profit is left.
 */
export function checkPrice(
  line: { name: string; listPrice: number; cost: number; minPrice?: number; price: number; discount: number },
  rules: PricingRules,
): { error?: string; warning?: string } {
  const money = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const net = Math.round((line.price - (line.discount || 0)) * 100) / 100;
  const { floor, reason } = lowestPrice(line, rules);
  if (net + 0.004 < floor) {
    if (reason === 'cost') {
      return {
        error: rules.isOwner
          ? `${line.name}: ${money(net)} is below the cost price (${money(floor)}). Nobody can sell below cost.`
          : `${line.name}: this price is below what the item cost. Ask the owner.`,
      };
    }
    return { error: `${line.name}: the lowest price you can give is ${money(floor)}. Ask the owner for a bigger discount.` };
  }
  if (rules.isOwner && line.cost > 0) {
    const fullProfit = line.listPrice - line.cost;
    const given = line.listPrice - net;
    if (fullProfit > 0 && given > fullProfit * OWNER_WARN_SHARE + 0.004) {
      const share = Math.min(100, (given / fullProfit) * 100);
      return {
        warning: `${line.name}: this discount gives away ${share.toFixed(0)}% of the profit — cost ${money(line.cost)}, profit left ${money(net - line.cost)} per unit`,
      };
    }
  }
  return {};
}

/** The rules for the person at the till, from their roles and the business's Sales settings */
export function usePricingRules(): PricingRules {
  const roles = useAuthStore((s) => s.user?.roles);
  const { activeBusiness, activeBranch } = useBusinessStore();
  const { data: settings } = useEffectiveSettings(activeBusiness?.uuid, activeBranch?.uuid);
  return useMemo(() => {
    const values = Object.fromEntries(
      ((settings ?? []) as { key: string; value: string | null }[]).map((s) => [s.key, s.value]),
    );
    const isOwner = (roles ?? []).some((r) =>
      ['owner', 'super admin', 'super_admin', 'superadmin'].includes(String(r).trim().toLowerCase()),
    );
    const pct = Number(values.max_discount_percentage);
    return {
      isOwner,
      allowDiscounts: values.allow_discounts !== 'false',
      staffPct: Number.isFinite(pct) ? pct : 5,
    };
  }, [roles, settings]);
}
