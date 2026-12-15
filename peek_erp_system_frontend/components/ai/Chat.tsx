'use client';

import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUp, Copy, Loader2, Sparkles, Square, ThumbsDown, ThumbsUp } from 'lucide-react';
import { toast } from 'sonner';
import { aiService } from '@/services/ai.service';
import { useAiStore } from '@/store/ai.store';
import { cn } from '@/utils/cn';
import type { AiStatus, ChatMessage } from '@/types/ai.types';
import { Blocks } from './Blocks';
import { Markdown } from './Markdown';
import { describeSource } from './format';

interface ChatProps {
  status: AiStatus;
  /** Questions offered before the first one is asked. */
  starters: string[];
  className?: string;
}

export function Chat({ status, starters, className }: ChatProps) {
  const { messages, busy, branchId, conversationId, ask, stop, setBranch } = useAiStore();
  const [text, setText] = useState('');
  const scroller = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const client = useQueryClient();

  // Follow the answer as it grows, unless the reader has scrolled up
  useEffect(() => {
    const el = scroller.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  useEffect(() => {
    if (busy) return;
    client.invalidateQueries({ queryKey: ['ai', 'conversations'] });
    client.invalidateQueries({ queryKey: ['ai', 'actions'] }); // the answer may have added or replaced drafts
  }, [busy, conversationId, client]);

  const send = (question: string) => {
    if (!question.trim() || busy) return;
    follow.current = true;
    setText('');
    void ask(question);
  };

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4"
      >
        {!messages.length && (
          <div className="mx-auto max-w-xl py-4">
            <h2 className="text-lg font-semibold">Ask about your business</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Ask in English, தமிழ் or සිංහල. Figures always come from your own records.
              {!status.explanations_available &&
                ' AI explanations are not set up yet, so you will see the figures without a written explanation. The owner can choose a free or paid AI service in Settings, AI Assistant.'}
            </p>
            <Suggestions items={starters} onPick={send} />
          </div>
        )}
        {messages.map((m, i) => (
          <Message
            key={m.id}
            message={m}
            working={busy && i === messages.length - 1}
            onPick={i === messages.length - 1 && !busy ? send : undefined}
          />
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
        className="border-t border-border p-3"
      >
        <div className="rounded-xl border border-input bg-card focus-within:ring-2 focus-within:ring-ring">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // isComposing: Enter also confirms a word in Tamil and Sinhala keyboards
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(text);
              }
            }}
            rows={2}
            maxLength={2000}
            aria-label="Your question"
            placeholder="Ask a question…"
            className="block max-h-40 w-full resize-none bg-transparent px-3 pt-2.5 text-sm outline-none placeholder:text-muted-foreground"
          />
          <div className="flex items-center justify-between gap-2 p-2">
            {status.branches.length > 1 ? (
              <select
                aria-label="Branch"
                value={branchId ?? ''}
                onChange={(e) => setBranch(e.target.value || null)}
                className="h-8 max-w-48 rounded-lg bg-muted px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">All branches</option>
                {status.branches.map((b) => <option key={b.uuid} value={b.uuid}>{b.name}</option>)}
              </select>
            ) : (
              <span className="px-2 text-xs text-muted-foreground">{status.branches[0]?.name}</span>
            )}
            {busy ? (
              <button type="button" onClick={stop} aria-label="Stop" className="flex h-8 w-8 items-center justify-center rounded-lg bg-foreground text-background">
                <Square className="h-3 w-3 fill-current" />
              </button>
            ) : (
              <button type="submit" disabled={!text.trim()} aria-label="Send" className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground disabled:opacity-40">
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}

function Suggestions({ items, onPick }: { items: string[]; onPick: (q: string) => void }) {
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {items.map((q) => (
        <button key={q} type="button" onClick={() => onPick(q)} className="rounded-full border border-border bg-card px-3 py-1.5 text-left text-xs hover:border-primary hover:text-primary">
          {q}
        </button>
      ))}
    </div>
  );
}

function Message({ message: m, working, onPick }: { message: ChatMessage; working: boolean; onPick?: (q: string) => void }) {
  if (m.role === 'user') {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm text-primary-foreground">{m.content}</p>
      </div>
    );
  }
  const scopes = [...new Set((m.sources ?? []).map(describeSource))];
  return (
    <div className="flex gap-3">
      <Sparkles className="mt-0.5 hidden h-4 w-4 shrink-0 text-primary sm:block" aria-hidden />
      <div className="min-w-0 flex-1 space-y-3">
        {m.content && <div aria-live="polite" aria-busy={working}><Markdown text={m.content} /></div>}
        {!!m.blocks?.length && <Blocks blocks={m.blocks} />}
        {working && !m.content && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {m.blocks?.length ? 'Writing the answer…' : 'Looking at your records…'}
          </p>
        )}
        {m.error && <p role="alert" className="text-sm text-destructive">{m.error}</p>}
        {m.saved && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {scopes.map((s) => <span key={s}>{s}</span>)}
            {m.usage && (m.usage.from_cache || m.usage.output_tokens > 0) && (
              <span>{m.usage.from_cache ? 'Saved answer, 0 tokens' : `${(m.usage.input_tokens + m.usage.output_tokens).toLocaleString()} tokens`}</span>
            )}
            <Actions message={m} />
          </div>
        )}
        {onPick && !!m.suggestions?.length && <Suggestions items={m.suggestions} onPick={onPick} />}
      </div>
    </div>
  );
}

function Actions({ message }: { message: ChatMessage }) {
  const [rating, setRating] = useState<'up' | 'down' | null>(null);
  const rate = (value: 'up' | 'down') => {
    setRating(value);
    aiService.rateMessage(message.id, value).catch(() => {
      setRating(null);
      toast.error('Could not save your feedback');
    });
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      toast.success('Copied');
    } catch {
      toast.error('Could not copy');
    }
  };
  const button = 'rounded p-1 hover:bg-muted hover:text-foreground';
  return (
    <span className="flex items-center">
      <button type="button" onClick={copy} aria-label="Copy answer" title="Copy" className={button}><Copy className="h-3.5 w-3.5" /></button>
      <button type="button" onClick={() => rate('up')} aria-label="Good answer" aria-pressed={rating === 'up'} title="Good answer" className={cn(button, rating === 'up' && 'text-primary')}><ThumbsUp className="h-3.5 w-3.5" /></button>
      <button type="button" onClick={() => rate('down')} aria-label="Bad answer" aria-pressed={rating === 'down'} title="Bad answer" className={cn(button, rating === 'down' && 'text-primary')}><ThumbsDown className="h-3.5 w-3.5" /></button>
    </span>
  );
}
