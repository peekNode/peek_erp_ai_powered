'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { getCustomerDisplayPublicConfig, type CustomerDisplayPublicConfig } from '@/services/customerDisplay.service';

type CustomerViewItem = {
  name: string;
  qty: number;
  unit_price: number;
  discount_per_unit?: number;
  line_total: number;
};

type CustomerViewPayload = {
  items: CustomerViewItem[];
  totals: { gross: number; discount: number; total: number };
  meta?: { updated_at?: string; sales_no?: string };
};

function money(n: number) {
  if (!Number.isFinite(n)) return '0.00';
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function CustomerDisplayPage() {
  const token = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const u = new URL(window.location.href);
    return u.searchParams.get('token') || '';
  }, []);

  const [config, setConfig] = useState<CustomerDisplayPublicConfig | null>(null);
  const [payload, setPayload] = useState<CustomerViewPayload>({
    items: [],
    totals: { gross: 0, discount: 0, total: 0 },
  });
  const [promoIdx, setPromoIdx] = useState(0);
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  const activePromos = (config?.promotions || []).slice().sort((a, b) => a.sort_order - b.sort_order);
  const promoUrl = activePromos.length ? activePromos[promoIdx % activePromos.length]?.image_url : null;
  const intervalMs = config?.carousel_interval_ms ?? 8000;

  useEffect(() => {
    if (!token) return;
    getCustomerDisplayPublicConfig(token)
      .then(setConfig)
      .catch(() => setConfig(null));
  }, [token]);

  useEffect(() => {
    if (!token) return;
    const WS_URL = process.env.NEXT_PUBLIC_NOTIFICATION_WS_URL || 'http://localhost:8000';
    const s = io(WS_URL, {
      auth: { token },
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 15000,
      timeout: 5000,
    });

    socketRef.current = s;

    s.on('connect', () => {
      setConnected(true);
      s.emit('pos:customer_view:snapshot');
    });
    s.on('disconnect', () => setConnected(false));

    s.on('pos:customer_view:update', (p: CustomerViewPayload) => {
      if (p && Array.isArray(p.items) && p.totals) setPayload(p);
    });
    s.on('pos:customer_view:snapshot', (p: CustomerViewPayload | null) => {
      if (p && Array.isArray(p.items) && p.totals) setPayload(p);
    });

    return () => {
      s.disconnect();
      socketRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    if (!activePromos.length) return;
    const t = window.setInterval(() => setPromoIdx((i) => i + 1), Math.max(1000, intervalMs));
    return () => window.clearInterval(t);
  }, [activePromos.length, intervalMs]);

  const branding = config?.branding_image_url;

  return (
    <div className="min-h-screen w-full bg-black text-white">
      <div
        className="min-h-screen w-full"
        style={{
          backgroundImage: branding ? `url(${branding})` : undefined,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        {/* Overlay */}
        <div className="min-h-screen w-full bg-black/60">
          <div className="flex min-h-screen w-full flex-col">
            <div className="flex items-center justify-between px-6 py-4">
              <div className="text-lg font-semibold tracking-wide">Customer Display</div>
              <div className="text-sm opacity-80">
                {connected ? 'Connected' : 'Offline'} {config?.enabled === false ? '(Disabled)' : ''}
              </div>
            </div>

            <div className="flex flex-1 flex-col gap-4 px-6 pb-6 lg:flex-row">
              <div className="relative flex-1 overflow-hidden rounded-2xl border border-white/10 bg-white/5">
                {promoUrl ? (
                  <div
                    className="absolute inset-0"
                    style={{
                      backgroundImage: `url(${promoUrl})`,
                      backgroundSize: 'contain',
                      backgroundRepeat: 'no-repeat',
                      backgroundPosition: 'center',
                      filter: 'saturate(1.05)',
                    }}
                  />
                ) : null}
                <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/30 to-black/60" />

                <div className="relative z-10 flex h-full flex-col justify-end p-6">
                  <div className="text-2xl font-semibold">Welcome</div>
                  <div className="mt-1 text-sm opacity-80">
                    Promotions {activePromos.length ? `(${promoIdx % activePromos.length + 1}/${activePromos.length})` : ''}
                  </div>
                </div>
              </div>

              <div className="w-full max-w-xl rounded-2xl border border-white/10 bg-black/40 backdrop-blur">
                <div className="border-b border-white/10 px-6 py-4">
                  <div className="text-lg font-semibold">Bill Preview</div>
                  <div className="text-xs opacity-70">
                    {payload.meta?.updated_at ? `Updated ${new Date(payload.meta.updated_at).toLocaleTimeString()}` : ' '}
                  </div>
                </div>

                <div className="max-h-[55vh] overflow-auto px-6 py-4">
                  {payload.items.length ? (
                    <div className="space-y-3">
                      {payload.items.map((it, idx) => (
                        <div key={`${it.name}-${idx}`} className="flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <div className="truncate font-medium">{it.name}</div>
                            <div className="text-xs opacity-70">
                              {it.qty} × {money(it.unit_price)}
                              {it.discount_per_unit ? ` (disc ${money(it.discount_per_unit)})` : ''}
                            </div>
                          </div>
                          <div className="shrink-0 font-semibold">{money(it.line_total)}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-10 text-center text-sm opacity-70">No items yet</div>
                  )}
                </div>

                <div className="border-t border-white/10 px-6 py-4">
                  <div className="flex justify-between text-sm opacity-80">
                    <span>Gross</span>
                    <span>{money(payload.totals.gross)}</span>
                  </div>
                  <div className="mt-2 flex justify-between text-sm opacity-80">
                    <span>Discount</span>
                    <span>{money(payload.totals.discount)}</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xl font-semibold">
                    <span>Total</span>
                    <span>{money(payload.totals.total)}</span>
                  </div>
                </div>
              </div>
            </div>

            {!branding ? (
              <div className="px-6 pb-6 text-sm opacity-70">
                Branding image not configured for this branch.
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

