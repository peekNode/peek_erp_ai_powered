'use client';

import { useMemo } from 'react';
import { useBusinessStore } from '@/store/business.store';

/**
 * Currency symbol for the active business's default currency (e.g. "LKR" -> "LKR",
 * "USD" -> "$"). Falls back to "Rs" when the currency is unknown.
 */
export function useCurrencySymbol(): string {
  const code = useBusinessStore((s) => s.activeBusiness?.defaultCurrency) ?? 'LKR';
  return useMemo(() => {
    try {
      return (
        (0)
          .toLocaleString('en-US', {
            style: 'currency',
            currency: code,
            minimumFractionDigits: 0,
            maximumFractionDigits: 0,
          })
          .replace(/[\d.,\s]/g, '')
          .trim() || 'Rs'
      );
    } catch {
      return 'Rs';
    }
  }, [code]);
}
