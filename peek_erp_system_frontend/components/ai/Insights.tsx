'use client';

import { useState } from 'react';
import { Check, ClipboardList, Loader2, MessageSquare, Undo2, X } from 'lucide-react';
import { useAiInsights, useInsightStatus, usePrepareAction } from '@/hooks/useAi';
import { useAiStore } from '@/store/ai.store';
import type { AiStatus, Insight } from '@/types/ai.types';
import { PriorityIcon } from './Blocks';
import { formatDay } from './format';

/** Findings calculated from the records with fixed rules. They use no AI tokens. */
export function Insights({ status, onAsk, onPrepared }: { status: AiStatus; onAsk: (question: string) => void; onPrepared: () => void }) {
  const { branchId, setBranch, busy } = useAiStore();
  const [showHandled, setShowHandled] = useState(false);
  const { data, isLoading, isError } = useAiInsights(branchId);
  const change = useInsightStatus();
  const prepare = usePrepareAction(onPrepared);

  if (isLoading) return <div className="flex justify-center p-12"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  if (isError || !data) return <p className="p-6 text-sm text-destructive">The insights could not be loaded.</p>;

  const open = data.items.filter((i) => i.status === 'open');
  const handled = data.items.filter((i) => i.status !== 'open');
  const urgent = open.filter((i) => i.priority === 'high').length;

  const row = (i: Insight) => (
    <li key={i.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
      <div className="flex flex-1 gap-3">
        <PriorityIcon priority={i.priority} />
        <div>
          <p className="text-sm leading-relaxed">{i.text}</p>
          <p className="mt-1 text-xs capitalize text-muted-foreground">
            {i.category}{i.status !== 'open' && ` · ${i.status}`}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 gap-1 pl-7 sm:pl-0">
        {i.status === 'open' ? (
          <>
            {i.can_prepare_order && (
              <Action label="Prepare orders" icon={ClipboardList} disabled={prepare.isPending} onClick={() => prepare.mutate({ type: 'purchase_order', branchId: i.branch_id })} />
            )}
            {status.explanations_available && (
              <Action label="Ask about this" icon={MessageSquare} disabled={busy} onClick={() => onAsk(i.text)} />
            )}
            <Action label="Done" icon={Check} disabled={change.isPending} onClick={() => change.mutate({ id: i.id, status: 'done' })} />
            <Action label="Dismiss" icon={X} disabled={change.isPending} onClick={() => change.mutate({ id: i.id, status: 'dismissed' })} />
          </>
        ) : (
          <Action label="Reopen" icon={Undo2} disabled={change.isPending} onClick={() => change.mutate({ id: i.id, status: 'open' })} />
        )}
      </div>
    </li>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          <strong className="font-semibold">{open.length}</strong> open, <strong className="font-semibold">{urgent}</strong> urgent
          <span className="text-muted-foreground"> · as of {formatDay(data.as_of)}</span>
        </p>
        {status.branches.length > 1 && (
          <select aria-label="Branch" value={branchId ?? ''} onChange={(e) => setBranch(e.target.value || null)} className="h-9 rounded-lg border border-input bg-card px-3 text-sm">
            <option value="">All branches</option>
            {status.branches.map((b) => <option key={b.uuid} value={b.uuid}>{b.name}</option>)}
          </select>
        )}
      </div>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {open.length ? open.map(row) : <li className="p-6 text-sm text-muted-foreground">Nothing needs attention right now.</li>}
      </ul>
      {handled.length > 0 && (
        <>
          <button type="button" aria-expanded={showHandled} onClick={() => setShowHandled(!showHandled)} className="text-sm text-muted-foreground hover:text-foreground">
            {showHandled ? 'Hide' : 'Show'} handled ({handled.length})
          </button>
          {showHandled && <ul className="divide-y divide-border rounded-xl border border-border bg-card opacity-75">{handled.map(row)}</ul>}
        </>
      )}
    </div>
  );
}

function Action({ label, icon: Icon, ...props }: { label: string; icon: React.ElementType; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" {...props} className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50">
      <Icon className="h-3.5 w-3.5" /> {label}
    </button>
  );
}
