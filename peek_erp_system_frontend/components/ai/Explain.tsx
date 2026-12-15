'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, MessageCircleQuestion, RefreshCw, Sparkles, X } from 'lucide-react';
import { usePermission } from '@/hooks/usePermission';
import { useAiGuide, useAiStatus } from '@/hooks/useAi';
import { aiService } from '@/services/ai.service';
import { useAiStore } from '@/store/ai.store';
import type { Explanation, ExplainView } from '@/types/ai.types';
import { Markdown } from './Markdown';
import { Preferences } from './Preferences';

const ViewContext = createContext<ExplainView | null>(null);

/** Says which screen, dates and branch the Explain buttons below it are about. */
export function ExplainProvider({ view, children }: { view: ExplainView; children: React.ReactNode }) {
  return <ViewContext.Provider value={view}>{children}</ViewContext.Provider>;
}

/** Null when this user has no AI assistant. */
function useAssistant() {
  const { hasPermission } = usePermission();
  const { data } = useAiStatus(hasPermission('BACKEND:AI:ASSISTANT:CREATE'));
  return data?.enabled ? data : null;
}

/**
 * The text someone already had written for this view is shown at once and costs nothing.
 * The AI service is only called by write(), so only after a click.
 */
function useExplanation(view: ExplainView, section: string | null, enabled: boolean) {
  const client = useQueryClient();
  const queryKey = ['ai', 'explain', view, section];
  const id = JSON.stringify(queryKey);
  const saved = useQuery({
    queryKey,
    queryFn: () => aiService.explain({ ...view, section, cached_only: true }),
    enabled,
    staleTime: 5 * 60_000,
  });
  const [live, setLive] = useState<{ id: string; text: string; busy: boolean; notice: string | null } | null>(null);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  const write = async (refresh = false) => {
    running.current?.abort();
    const own = new AbortController();
    running.current = own;
    setLive({ id, text: '', busy: true, notice: null });
    try {
      const result = await aiService.explain({ ...view, section, refresh }, own.signal, (text) => setLive({ id, text, busy: true, notice: null }));
      if (result.text) client.setQueryData(queryKey, result);
      if (running.current === own) setLive(result.notice ? { id, text: '', busy: false, notice: result.notice } : null);
    } catch (e) {
      if (running.current === own && !own.signal.aborted) setLive({ id, text: '', busy: false, notice: (e as Error).message });
    }
  };

  const now = live?.id === id ? live : null; // dates or branch changed meanwhile: not about this view
  const result: Explanation | undefined = saved.data;
  return {
    write,
    busy: now?.busy ?? false,
    notice: now?.notice ?? null,
    text: now?.busy ? now.text : (result?.text ?? ''),
    writtenAt: now?.busy ? null : (result?.written_at ?? null),
    loading: saved.isLoading,
  };
}

const button =
  'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50';
const quiet = `${button} text-muted-foreground hover:bg-muted/50 hover:text-foreground`;

function Answer({ x, branchId }: { x: ReturnType<typeof useExplanation>; branchId: string | null }) {
  return (
    <div className="space-y-3" aria-live="polite" aria-busy={x.busy}>
      {x.text && <Markdown text={x.text} />}
      {x.busy && !x.text && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Reading the figures…</p>
      )}
      {x.notice && <p className="text-sm text-amber-700 dark:text-amber-400">{x.notice}</p>}
      <div className="flex flex-wrap items-center gap-1">
        {!x.busy && !x.text && !x.loading && (
          <button type="button" onClick={() => x.write()} className={`${button} bg-primary text-primary-foreground hover:bg-primary/90`}>
            <Sparkles className="h-3.5 w-3.5" aria-hidden /> Explain my figures
          </button>
        )}
        {!x.busy && x.text && (
          <button type="button" onClick={() => x.write(true)} className={quiet} title="Write it again with the newest figures">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            {x.writtenAt ? `Written at ${new Date(x.writtenAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Write again'}
          </button>
        )}
        <button
          type="button"
          className={quiet}
          onClick={() => {
            const assistant = useAiStore.getState();
            assistant.setBranch(branchId);
            assistant.setOpen(true);
          }}
        >
          <MessageCircleQuestion className="h-3.5 w-3.5" aria-hidden /> Ask a question
        </button>
      </div>
    </div>
  );
}

/** The whole screen in three short lines. */
export function ExplainScreen({ title = 'In simple words' }: { title?: string }) {
  const view = useContext(ViewContext)!;
  const status = useAssistant();
  const x = useExplanation(view, null, !!status);
  if (!status) return null;
  return (
    <section className="rounded-2xl border border-primary/25 bg-primary/5 p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold"><Sparkles className="h-4 w-4 text-primary" aria-hidden /> {title}</h2>
        <Preferences status={status} languageOnly />
      </div>
      <Answer x={x} branchId={view.branch_id} />
    </section>
  );
}

/** A chart heading with an Explain button. `explain` is "<screen>.<part>", as in the server's guide. */
export function ExplainHeader({ title, subtitle, explain }: { title: string; subtitle?: string; explain?: string }) {
  const view = useContext(ViewContext);
  const status = useAssistant();
  const [open, setOpen] = useState(false);
  const part = explain?.split('.')[1] ?? null;
  return (
    <div className="border-b border-border/40 p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {explain && view && status && (
          <button type="button" aria-expanded={open} aria-label={`Explain: ${title}`} onClick={() => setOpen(!open)} className={`${button} shrink-0 border border-border/60 hover:bg-muted/50`}>
            {open ? <X className="h-3.5 w-3.5" aria-hidden /> : <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden />}
            {open ? 'Close' : 'Explain'}
          </button>
        )}
      </div>
      {open && view && explain && part && <ChartPanel id={explain} view={view} part={part} />}
    </div>
  );
}

function ChartPanel({ id, view, part }: { id: string; view: ExplainView; part: string }) {
  const { data: guide } = useAiGuide();
  const x = useExplanation(view, part, true);
  return (
    <div className="mt-4 space-y-3 rounded-xl bg-muted/30 p-4">
      <p className="text-sm leading-relaxed">{guide?.[id] ?? '…'}</p>
      <Answer x={x} branchId={view.branch_id} />
    </div>
  );
}
