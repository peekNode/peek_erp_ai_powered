'use client';

import { useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Approvals } from '@/components/ai/Actions';
import { Chat } from '@/components/ai/Chat';
import { Insights } from '@/components/ai/Insights';
import { Preferences } from '@/components/ai/Preferences';
import { Usage } from '@/components/ai/Usage';
import { startersFor } from '@/components/ai/starters';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAiActions, useAiConversations, useAiStatus, useDeleteConversation } from '@/hooks/useAi';
import { usePermission } from '@/hooks/usePermission';
import { useAiStore } from '@/store/ai.store';
import { cn } from '@/utils/cn';

type Tab = 'ask' | 'insights' | 'approvals' | 'usage';

export default function IntelligencePage() {
  const [tab, setTab] = useState<Tab>('ask');
  const { hasPermission } = usePermission();
  const { data: status, isLoading } = useAiStatus();
  const { data: waiting = [] } = useAiActions({ open: true }, Boolean(status?.enabled));
  const ask = useAiStore((s) => s.ask);

  if (isLoading) return <div className="flex h-[50vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (!status) return <p className="text-sm text-destructive">The assistant is not available right now.</p>;
  if (!status.enabled) return <p className="text-sm text-muted-foreground">The AI assistant is switched off for this business. The owner can switch it on in Settings, AI Assistant.</p>;

  const tabs: [Tab, string][] = [['ask', 'Ask'], ['insights', 'Insights'], ['approvals', waiting.length ? `Approvals (${waiting.length})` : 'Approvals']];
  if (hasPermission('BACKEND:AI:USAGE:READ')) tabs.push(['usage', 'Usage']);

  return (
    <div>
      <PageHeader title="Peek Intelligence" className="mb-4" actions={<Preferences status={status} />} />
      <div role="tablist" className="mb-4 flex gap-1 border-b border-border">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn('-mb-px border-b-2 px-4 py-2 text-sm', tab === key ? 'border-primary font-semibold text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'ask' && (
        <div className="flex h-[calc(100vh-15rem)] min-h-[420px] overflow-hidden rounded-xl border border-border bg-background">
          <History />
          <Chat status={status} starters={[...new Set([...startersFor(status, '', 6), ...status.reports])]} className="min-w-0 flex-1" />
        </div>
      )}
      {tab === 'insights' && (
        <Insights
          status={status}
          onPrepared={() => setTab('approvals')}
          onAsk={(text) => {
            setTab('ask');
            void ask(`Explain this finding and what to do about it: ${text}`);
          }}
        />
      )}
      {tab === 'approvals' && <Approvals />}
      {tab === 'usage' && <Usage />}
    </div>
  );
}

function History() {
  const { data = [] } = useAiConversations();
  const { conversationId, load, startNew } = useAiStore();
  const remove = useDeleteConversation();

  return (
    <nav aria-label="Conversations" className="hidden w-60 shrink-0 flex-col border-r border-border md:flex">
      <button type="button" onClick={startNew} className="m-3 flex items-center justify-center gap-2 rounded-lg border border-border bg-card py-2 text-sm hover:border-primary hover:text-primary">
        <Plus className="h-4 w-4" /> New conversation
      </button>
      <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
        {data.map((c) => (
          <li key={c.id} className={cn('group flex items-center rounded-lg hover:bg-muted', c.id === conversationId && 'bg-muted')}>
            <button
              type="button"
              onClick={() => load(c.id).catch(() => toast.error('Could not open the conversation'))}
              className="min-w-0 flex-1 truncate px-2.5 py-2 text-left text-sm"
              title={c.title}
            >
              {c.title}
            </button>
            <button
              type="button"
              aria-label={`Delete ${c.title}`}
              onClick={() => {
                if (!window.confirm('Delete this conversation?')) return;
                remove.mutate(c.id);
                if (c.id === conversationId) startNew();
              }}
              className="mr-1 rounded p-1 text-muted-foreground opacity-0 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
