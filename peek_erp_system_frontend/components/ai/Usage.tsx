'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAiUsage } from '@/hooks/useAi';
import type { Block } from '@/types/ai.types';
import { Blocks } from './Blocks';

const usd = (v: number) => (v > 0 && v < 0.0001 ? '<$0.0001' : `$${v.toFixed(v < 1 ? 4 : 2)}`);

export function Usage() {
  const [days, setDays] = useState(30);
  const { data, isLoading, isError } = useAiUsage(days);

  if (isLoading) return <div className="flex justify-center p-12"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  if (isError || !data) return <p className="p-6 text-sm text-destructive">The usage could not be loaded.</p>;

  const { totals, month } = data;
  const used = month.limit ? Math.min(100, (month.tokens / month.limit) * 100) : null;
  const tiles: [string, string][] = [
    ['Questions', totals.questions.toLocaleString()],
    ['Estimated cost', usd(totals.estimated_cost)],
    ['Cost per conversation', totals.conversations ? usd(totals.estimated_cost / totals.conversations) : '–'],
    ['Tokens', (totals.input_tokens + totals.output_tokens).toLocaleString()],
    ['Input reused at low price', totals.input_tokens ? `${Math.round((totals.cached_input_tokens / totals.input_tokens) * 100)}%` : '–'],
    ['Answered from saved answers', totals.answered_from_cache.toLocaleString()],
    ['Failed', totals.failed.toLocaleString()],
    ['Average time', totals.average_response_ms ? `${(totals.average_response_ms / 1000).toFixed(1)} s` : '–'],
  ];
  const blocks: Block[] = [
    { type: 'chart', title: 'Tokens per day', chart: 'bar', x: 'date', format: 'num', series: [{ key: 'tokens', label: 'Tokens' }], rows: data.daily },
    {
      type: 'table', title: 'Models', total: data.models.length,
      columns: [
        { key: 'model', label: 'Model', format: 'text' },
        { key: 'questions', label: 'Questions', format: 'num' },
        { key: 'tokens', label: 'Tokens', format: 'num' },
        { key: 'cost', label: 'Estimated cost', format: 'text' },
      ],
      rows: data.models.map((m) => ({ model: m.model, questions: m.questions, tokens: m.tokens, cost: usd(m.estimated_cost) })),
    },
    {
      type: 'table', title: 'Records looked up', total: data.tools.length,
      columns: [
        { key: 'tool', label: 'Information', format: 'text' },
        { key: 'calls', label: 'Times', format: 'num' },
        { key: 'not_successful', label: 'Denied or failed', format: 'num' },
        { key: 'average_ms', label: 'Average ms', format: 'num' },
      ],
      rows: data.tools.map((t) => ({ ...t, tool: t.tool.replace(/^get_/, '').replace(/_/g, ' ') })),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          This month: <strong className="font-semibold">{month.tokens.toLocaleString()}</strong>
          {month.limit ? ` of ${month.limit.toLocaleString()} tokens` : ' tokens (no limit)'}
        </p>
        <select aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))} className="h-9 rounded-lg border border-input bg-card px-3 text-sm">
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>
      {used !== null && (
        <div role="progressbar" aria-label="Monthly limit used" aria-valuenow={Math.round(used)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-muted">
          <div className={used >= 80 ? 'h-full bg-warning' : 'h-full bg-primary'} style={{ width: `${used}%` }} />
        </div>
      )}
      {used !== null && used >= 80 && (
        <p className="text-sm">{Math.round(used)}% of the monthly limit is used. After that, answers show figures without an explanation. Change the limit in Settings, AI Assistant.</p>
      )}
      <dl className="grid grid-cols-2 gap-4 rounded-xl border border-border bg-card p-4 md:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-lg font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">Models without a known price count as $0.</p>
      <Blocks blocks={blocks} />
    </div>
  );
}
