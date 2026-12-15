'use client';

import { useCallback, useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { salesService } from '@/services/sales.service';
import type { AnyCartItem, CartItem, Sale, SaleSuggestion } from '@/types/sales.types';

const SHOWN = 4;
const NONE: SaleSuggestion[] = [];

/**
 * Products that go well with what is on the bill. The server sends more than the box shows,
 * so when one is added or removed the next one takes its place at once.
 */
export function useSuggestions(cart: AnyCartItem[], branchId: string | null | undefined, enabled: boolean) {
  const [removed, setRemoved] = useState<string[]>([]);
  const [added, setAdded] = useState<string[]>([]);
  const products = useMemo(
    () => [...new Set(cart.filter((c): c is CartItem => 'stock_uuid' in c).map((c) => c.product_uuid))],
    [cart],
  );
  const active = enabled && !!branchId && products.length > 0;
  const { data } = useQuery({
    queryKey: ['sale-suggestions', branchId, products],
    queryFn: () => salesService.getSuggestions(products.slice(-100)),
    enabled: active,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    retry: false, // an extra, never in the way of billing
  });

  const items = active ? (data ?? NONE).filter((s) => !products.includes(s.product_uuid) && !removed.includes(s.product_uuid)).slice(0, SHOWN) : NONE;

  const remove = useCallback((id: string) => setRemoved((r) => [...r, id]), []);
  const markAdded = useCallback((id: string) => setAdded((a) => [...a, id]), []);
  const reset = useCallback(() => {
    setRemoved([]);
    setAdded([]);
  }, []);
  /** Lets the owner see what the suggestions bring in. Never disturbs the cashier. */
  const report = (sale: Sale) => {
    if (added.length || removed.length) salesService.saveSuggestionResults({ sale_uuid: sale.uuid, added, removed }).catch(() => {});
  };
  return { items, remove, markAdded, reset, report };
}
