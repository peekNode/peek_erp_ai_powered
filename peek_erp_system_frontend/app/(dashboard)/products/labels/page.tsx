'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, Printer, Trash2, Loader2, Barcode, Tag, Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageContainer } from '@/components/layout/PageContainer';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useBusinessStore } from '@/store/business.store';
import { usePrintContext } from '@/hooks/usePrintContext';
import { salesService } from '@/services/sales.service';
import type { StockSearchResult } from '@/types/sales.types';
import {
  LABEL_SIZES,
  type LabelItem,
  type LabelOptions,
  type LabelSize,
  labelsHtml,
  printLabels,
} from '@/utils/printLabels';

type Row = LabelItem & { key: string; stock?: number };

const SETTINGS_KEY = 'peek_label_settings';

const inputCls =
  'w-full h-9 bg-background border border-border/50 rounded-lg px-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40';
const labelCls = 'block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1';

const fmt = (n: number) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Saved = Pick<LabelOptions, 'kind' | 'size' | 'across' | 'gap' | 'showShop' | 'showExpOnBarcode'>;
const DEFAULTS: Saved = { kind: 'barcode', size: '50x25', across: 2, gap: 2, showShop: true, showExpOnBarcode: false };

function loadSettings(): Saved {
  if (typeof window === 'undefined') return DEFAULTS;
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') as Partial<Saved>;
    return {
      ...DEFAULTS,
      ...s,
      size: s.size && s.size in LABEL_SIZES ? s.size : DEFAULTS.size,
      across: s.across === 1 ? 1 : 2,
      gap: Number.isFinite(Number(s.gap)) ? Math.min(10, Math.max(0, Number(s.gap))) : DEFAULTS.gap,
    };
  } catch {
    return DEFAULTS;
  }
}

export default function LabelsPage() {
  const { activeBusiness, activeBranch } = useBusinessStore();
  const { ctx } = usePrintContext();

  const [settings, setSettings] = useState<Saved>(loadSettings);
  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);
  const set = (patch: Partial<Saved>) => setSettings((s) => ({ ...s, ...patch }));

  const [search, setSearch] = useState('');
  const term = useDebouncedValue(search.trim(), 300);
  const { data: found = [], isFetching } = useQuery({
    queryKey: ['label-stock-search', term, activeBranch?.uuid],
    queryFn: () => salesService.searchStock(term, activeBranch?.uuid),
    enabled: term.length >= 2,
  });

  const [rows, setRows] = useState<Row[]>([]);
  const add = (s: StockSearchResult) => {
    setRows((r) => {
      const existing = r.find((x) => x.key === s.uuid);
      if (existing) return r.map((x) => (x.key === s.uuid ? { ...x, copies: x.copies + 1 } : x));
      return [
        ...r,
        {
          key: s.uuid,
          name: s.product?.name ?? '—',
          barcode: s.product?.barcode || s.product?.sku || '',
          price: Number(s.selling_price),
          exp: s.expiry_date ? String(s.expiry_date).slice(0, 10) : '',
          mfd: '',
          copies: 1,
          stock: Number(s.available_quantity),
        },
      ];
    });
  };
  const update = (key: string, patch: Partial<Row>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  const options: LabelOptions = {
    ...settings,
    shopName: activeBusiness?.name,
    regNo: activeBusiness?.registrationNumber,
    currency: ctx.currency || 'Rs.',
  };
  const { w, h } = LABEL_SIZES[settings.size];
  const pageW = w * settings.across + settings.gap * (settings.across - 1);
  const total = rows.reduce((n, r) => n + Math.max(0, Math.floor(r.copies)), 0);

  // preview of the first rows, as they will print
  const preview = useMemo(() => {
    const sample = rows.length
      ? rows.map((r) => ({ ...r, copies: Math.min(r.copies, 2) })).slice(0, 3)
      : [{ name: 'Sample product name', barcode: '4792024011234', price: 1250, mfd: '2026-11-01', exp: '2027-11-01', copies: 2 }];
    // shrunk to fit the preview box; the printed size is not affected
    const fit = Math.min(1, 300 / ((pageW + 12) * 3.78));
    return labelsHtml(sample, options).replace('</head>', `<style>body{zoom:${fit.toFixed(2)}}</style></head>`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, settings, activeBusiness?.name, activeBusiness?.registrationNumber, ctx.currency]);

  const noRegNo = settings.kind === 'tag' && !activeBusiness?.registrationNumber;

  return (
    <PageContainer>
      <PageHeader
        title="Barcode labels & price tags"
        description="Print barcode stickers or price tags on your label printer, one or two stickers across."
      />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-5">
        <div className="space-y-5 min-w-0">
          {/* Find products */}
          <div className="rounded-2xl border border-border/40 bg-card p-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input className={cn(inputCls, 'h-11 pl-9 text-base')} placeholder="Search a product by name or barcode…"
                value={search} onChange={(e) => setSearch(e.target.value)} autoFocus />
              {isFetching && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-muted-foreground" />}
            </div>
            {term.length >= 2 && (
              <div className="mt-2 max-h-64 overflow-y-auto divide-y divide-border/20 rounded-xl border border-border/30">
                {found.length === 0 && !isFetching && <p className="p-3 text-sm text-muted-foreground">Nothing found.</p>}
                {found.map((s) => (
                  <button key={s.uuid} onClick={() => add(s)}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 text-left hover:bg-muted/30">
                    <span className="min-w-0">
                      <span className="block text-sm font-bold truncate">{s.product?.name}</span>
                      <span className="block text-[11px] text-muted-foreground font-mono">
                        {s.product?.barcode || 'no barcode'} · in stock {Number(s.available_quantity)}
                        {s.expiry_date ? ` · EXP ${String(s.expiry_date).slice(0, 10)}` : ''}
                      </span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      <b className="text-sm">{fmt(Number(s.selling_price))}</b>
                      <Plus className="w-4 h-4 text-primary" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* What to print */}
          <div className="rounded-2xl border border-border/40 bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[760px]">
                <thead className="bg-muted/20">
                  <tr className="text-[10px] uppercase tracking-widest text-muted-foreground">
                    <th className="px-3 py-2 text-left">Product</th>
                    <th className="px-3 py-2 text-left">Barcode</th>
                    <th className="px-3 py-2 text-right">Price</th>
                    <th className="px-3 py-2 text-left">MFD</th>
                    <th className="px-3 py-2 text-left">EXP</th>
                    <th className="px-3 py-2 text-right">Labels</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 && (
                    <tr><td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">Search above and click a product to add it.</td></tr>
                  )}
                  {rows.map((r) => (
                    <tr key={r.key} className="border-t border-border/20">
                      <td className="px-3 py-2 font-bold max-w-[220px] truncate">{r.name}</td>
                      <td className="px-3 py-2">
                        <input className={cn(inputCls, 'font-mono w-36')} value={r.barcode ?? ''}
                          onChange={(e) => update(r.key, { barcode: e.target.value })} />
                      </td>
                      <td className="px-3 py-2">
                        <input type="number" min="0" step="0.01" className={cn(inputCls, 'w-24 text-right')} value={r.price}
                          onChange={(e) => update(r.key, { price: Number(e.target.value) })} />
                      </td>
                      <td className="px-3 py-2">
                        <input type="date" className={cn(inputCls, 'w-36')} value={r.mfd ?? ''}
                          onChange={(e) => update(r.key, { mfd: e.target.value })} />
                      </td>
                      <td className="px-3 py-2">
                        <input type="date" className={cn(inputCls, 'w-36')} value={r.exp ?? ''}
                          onChange={(e) => update(r.key, { exp: e.target.value })} />
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center justify-end gap-1">
                          <input type="number" min="0" step="1" className={cn(inputCls, 'w-16 text-right')} value={r.copies}
                            onChange={(e) => update(r.key, { copies: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />
                          {!!r.stock && r.stock > 0 && (
                            <button title="One label for each item in stock" onClick={() => update(r.key, { copies: Math.ceil(r.stock!) })}
                              className="text-[10px] font-bold text-primary px-1.5 whitespace-nowrap">= stock</button>
                          )}
                        </div>
                      </td>
                      <td className="px-2">
                        <button onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))}
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Settings, preview, print */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-border/40 bg-card p-4 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {([
                { k: 'barcode', label: 'Barcode sticker', icon: Barcode },
                { k: 'tag', label: 'Price tag', icon: Tag },
              ] as const).map(({ k, label, icon: Icon }) => (
                <button key={k} onClick={() => set({ kind: k })}
                  className={cn('flex items-center justify-center gap-2 h-10 rounded-xl border-2 text-xs font-bold',
                    settings.kind === k ? 'border-primary bg-primary/10 text-primary' : 'border-border/40 text-muted-foreground')}>
                  <Icon className="w-4 h-4" /> {label}
                </button>
              ))}
            </div>

            <div>
              <label className={labelCls}>Sticker size (one sticker)</label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(LABEL_SIZES) as LabelSize[]).map((k) => (
                  <button key={k} onClick={() => set({ size: k })}
                    className={cn('h-9 rounded-lg border text-xs font-bold',
                      settings.size === k ? 'border-primary bg-primary/10 text-primary' : 'border-border/50 text-muted-foreground')}>
                    {LABEL_SIZES[k].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Stickers across</label>
                <div className="flex rounded-lg border border-border/50 p-0.5">
                  {([1, 2] as const).map((n) => (
                    <button key={n} onClick={() => set({ across: n })}
                      className={cn('flex-1 h-8 rounded-md text-xs font-bold', settings.across === n ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={labelCls}>Gap between (mm)</label>
                <input type="number" min="0" max="10" step="0.5" className={inputCls} disabled={settings.across === 1}
                  value={settings.gap} onChange={(e) => set({ gap: Math.min(10, Math.max(0, Number(e.target.value) || 0)) })} />
              </div>
            </div>

            <div className="space-y-2 text-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={settings.showShop} onChange={(e) => set({ showShop: e.target.checked })} />
                Shop name on the label
              </label>
              {settings.kind === 'barcode' && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={settings.showExpOnBarcode} onChange={(e) => set({ showExpOnBarcode: e.target.checked })} />
                  Expiry date on the barcode sticker
                </label>
              )}
            </div>
            {noRegNo && (
              <p className="text-xs font-bold text-amber-700 bg-amber-500/10 rounded-lg p-2">
                The business has no registration number yet, so the tag will print without it. Add it in the business details.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-border/40 bg-card p-4 space-y-3">
            <p className={labelCls}>Preview</p>
            <iframe title="Label preview" srcDoc={preview} sandbox=""
              className="w-full h-56 rounded-lg border border-border/40 bg-muted/30" />
            <Button className="w-full gap-2 rounded-xl h-11" disabled={total === 0}
              onClick={() => printLabels(rows, options)}>
              <Printer className="w-4 h-4" /> Print {total} label{total === 1 ? '' : 's'}
            </Button>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              In the print window choose the label printer, paper size <b>{pageW} × {h} mm</b> (one row
              {settings.across === 2 ? ' of two stickers' : ''}), margins <b>None</b> and scale <b>100%</b>.
              Set the same size once in the printer&apos;s own settings (Printing preferences → Page setup).
            </p>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
