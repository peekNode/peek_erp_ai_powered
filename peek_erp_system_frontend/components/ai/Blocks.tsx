'use client';

import { useState } from 'react';
import { useTheme } from 'next-themes';
import { AlertTriangle, ChevronLeft, ChevronRight, Download, Info } from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { useCurrencySymbol } from '@/hooks/useCurrencySymbol';
import { cn } from '@/utils/cn';
import type { AlertsBlock, Block, ChartBlock, MetricsBlock, Priority, TableBlock } from '@/types/ai.types';
import { ActionList } from './Actions';
import { compact, download, formatDay, formatValue, toCsv } from './format';

const PAGE = 8;
// Checked for colour blindness and contrast on light and dark cards
const SERIES = { light: ['#257de0', '#f47230', '#00b894'], dark: ['#338ced', '#e76624', '#00a888'] };

export function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <div className="space-y-3">
      {blocks.map((b, i) => {
        if (b.type === 'metrics') return <Metrics key={i} block={b} />;
        if (b.type === 'table') return <DataTable key={i} block={b} />;
        if (b.type === 'chart') return <Chart key={i} block={b} />;
        if (b.type === 'actions') return <ActionList key={i} ids={b.ids} />;
        return <Alerts key={i} block={b} />;
      })}
    </div>
  );
}

function Frame({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-3 text-card-foreground">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-muted-foreground">{title}</h4>
        {action}
      </div>
      {children}
    </section>
  );
}

function Metrics({ block }: { block: MetricsBlock }) {
  const currency = useCurrencySymbol();
  return (
    <Frame title={block.title}>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-x-4 gap-y-3">
        {block.items.map((item) => (
          <div key={item.key}>
            <dt className="text-xs text-muted-foreground">{item.label}</dt>
            <dd className="text-base font-semibold">{formatValue(item.value, item.format, currency)}</dd>
            {item.change !== undefined && item.change !== null && (
              // Neutral on purpose: more expenses or fewer returns are not "good" because they point up or down
              <dd className="text-xs text-muted-foreground" title={`Before: ${formatValue(item.previous, item.format, currency)}`}>
                {item.change >= 0 ? '▲' : '▼'} {formatValue(Math.abs(item.change), 'pct', currency)}
              </dd>
            )}
          </div>
        ))}
      </dl>
    </Frame>
  );
}

function DataTable({ block }: { block: TableBlock }) {
  const currency = useCurrencySymbol();
  const [page, setPage] = useState(0);
  const pages = Math.ceil(block.rows.length / PAGE);
  const rows = block.rows.slice(page * PAGE, (page + 1) * PAGE);

  return (
    <Frame
      title={block.total > block.rows.length ? `${block.title} (${block.rows.length} / ${block.total})` : block.title}
      action={
        block.rows.length > 0 && (
          <button
            type="button"
            onClick={() => download(`${block.title}.csv`, toCsv(block))}
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={`Download ${block.title} as CSV`}
            title="Download CSV"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        )
      }
    >
      {block.rows.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">No records</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                {block.columns.map((c, i) => (
                  <th key={c.key} className={cn('px-2 py-1.5 font-medium', i === 0 && 'pl-0', numeric(c.format) ? 'text-right' : 'text-left')}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-border/50 last:border-0">
                  {block.columns.map((c, j) => (
                    <td
                      key={c.key}
                      className={cn('px-2 py-1.5', j === 0 && 'min-w-28 pl-0 font-medium', numeric(c.format) ? 'whitespace-nowrap text-right tabular-nums' : 'text-left')}
                    >
                      {formatValue(r[c.key], c.format, currency)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <div className="mt-2 flex items-center justify-end gap-2 text-xs text-muted-foreground">
          <button type="button" aria-label="Previous rows" disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded p-1 hover:bg-muted disabled:opacity-30">
            <ChevronLeft className="h-4 w-4" />
          </button>
          {page + 1} / {pages}
          <button type="button" aria-label="Next rows" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className="rounded p-1 hover:bg-muted disabled:opacity-30">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </Frame>
  );
}

const numeric = (format: string) => format === 'num' || format === 'money' || format === 'pct';

function Chart({ block }: { block: ChartBlock }) {
  const currency = useCurrencySymbol();
  const { resolvedTheme } = useTheme();
  const colors = SERIES[resolvedTheme === 'dark' || resolvedTheme === 'contrast' ? 'dark' : 'light'];
  if (!block.rows.length) return null;

  const isDate = block.x === 'date';
  const tick = { fill: 'var(--color-muted-foreground)', fontSize: 11 };
  const label = (v: unknown) => (isDate ? formatDay(String(v), false) : String(v));
  // Long names read better along horizontal bars
  const horizontal = !isDate && block.rows.some((r) => String(r[block.x]).length > 9);
  const value = { tick, tickLine: false, axisLine: false, tickFormatter: compact } as const;
  const names = { dataKey: block.x, tick, tickLine: false, axisLine: { stroke: 'var(--color-border)' }, tickFormatter: label } as const;
  const tooltip = (
    <Tooltip
      cursor={block.chart === 'bar' ? { fill: 'var(--color-muted)' } : { stroke: 'var(--color-border)' }}
      contentStyle={{ background: 'var(--color-popover)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12 }}
      labelStyle={{ color: 'var(--color-muted-foreground)' }}
      itemStyle={{ color: 'var(--color-popover-foreground)' }}
      labelFormatter={label}
      formatter={(v, name) => [formatValue(Number(v), block.format, currency), name]}
    />
  );
  const legend = block.series.length > 1 && (
    <Legend itemSorter={null} iconSize={10} formatter={(text) => <span className="text-xs text-muted-foreground">{text}</span>} />
  );

  return (
    <Frame title={block.title}>
      <div style={{ height: horizontal ? Math.max(160, block.rows.length * (14 + 16 * block.series.length) + 50) : 220 }}>
        <ResponsiveContainer width="100%" height="100%">
          {block.chart === 'line' ? (
            <LineChart data={block.rows} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--color-border)" strokeOpacity={0.6} />
              <XAxis {...names} minTickGap={24} />
              <YAxis {...value} width={44} />
              {tooltip}
              {legend}
              {block.series.map((s, i) => (
                <Line key={s.key} dataKey={s.key} name={s.label} stroke={colors[i]} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
              ))}
            </LineChart>
          ) : (
            <BarChart data={block.rows} layout={horizontal ? 'vertical' : 'horizontal'} barGap={2} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={horizontal} horizontal={!horizontal} stroke="var(--color-border)" strokeOpacity={0.6} />
              {horizontal ? <XAxis type="number" {...value} /> : <XAxis {...names} />}
              {horizontal ? <YAxis type="category" {...names} width={130} interval={0} /> : <YAxis {...value} width={44} />}
              {tooltip}
              {legend}
              {block.series.map((s, i) => (
                <Bar key={s.key} dataKey={s.key} name={s.label} fill={colors[i]} maxBarSize={22} radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} isAnimationActive={false} />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </Frame>
  );
}

export function PriorityIcon({ priority }: { priority: Priority }) {
  return priority === 'high' ? (
    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-label="High priority" />
  ) : (
    <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" aria-label={`${priority} priority`} />
  );
}

function Alerts({ block }: { block: AlertsBlock }) {
  return (
    <Frame title={block.title}>
      {block.items.length === 0 ? (
        <p className="py-1 text-sm text-muted-foreground">Nothing needs attention right now.</p>
      ) : (
        <ul className="space-y-2">
          {block.items.map((a, i) => (
            <li key={i} className="flex gap-2 text-sm">
              <PriorityIcon priority={a.priority} />
              <span>{a.text}</span>
            </li>
          ))}
        </ul>
      )}
    </Frame>
  );
}
