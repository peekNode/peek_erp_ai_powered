'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Loader2, Maximize2, Plus, Sparkles, X } from 'lucide-react';
import { ROUTES } from '@/constants/routes';
import { usePermission } from '@/hooks/usePermission';
import { useAiStatus } from '@/hooks/useAi';
import { useAiStore } from '@/store/ai.store';
import { Chat } from './Chat';
import { startersFor } from './starters';

/** The assistant on every page. The same conversation continues on the Peek Intelligence page. */
export function AssistantPanel() {
  const pathname = usePathname();
  const { hasPermission } = usePermission();
  const { open, setOpen, startNew } = useAiStore();
  const allowed = hasPermission('BACKEND:AI:ASSISTANT:READ');
  // Not on its own page, and not on the billing screen, where it would cover the payment buttons
  const hiddenOn = [ROUTES.DASHBOARD.INTELLIGENCE, ROUTES.BUSINESS.SALES];
  const visible = allowed && !hiddenOn.some((route) => pathname.startsWith(route));
  const { data: status, isError } = useAiStatus(visible);

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open, setOpen]);

  if (!visible || (status && !status.enabled)) return null;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Ask Peek Intelligence"
        title="Ask Peek Intelligence"
        className="fixed bottom-5 right-5 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg hover:opacity-90"
      >
        <Sparkles className="h-5 w-5" />
      </button>
    );
  }

  const iconButton = 'rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground';
  return (
    <aside
      aria-label="Peek Intelligence"
      className="fixed inset-0 z-40 flex flex-col border border-border bg-background shadow-2xl sm:inset-auto sm:bottom-5 sm:right-5 sm:h-[min(720px,calc(100vh-5.5rem))] sm:w-[460px] sm:rounded-2xl"
    >
      <header className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <span className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="h-4 w-4 text-primary" /> Peek Intelligence</span>
        <span className="flex items-center gap-1">
          <button type="button" onClick={startNew} aria-label="New conversation" title="New conversation" className={iconButton}><Plus className="h-4 w-4" /></button>
          <Link href={ROUTES.DASHBOARD.INTELLIGENCE} aria-label="Open full page" title="Open full page" className={iconButton}><Maximize2 className="h-4 w-4" /></Link>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close" title="Close" className={iconButton}><X className="h-4 w-4" /></button>
        </span>
      </header>
      {status ? (
        <Chat status={status} starters={startersFor(status, pathname)} className="flex-1" />
      ) : (
        <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
          {isError ? 'The assistant is not available right now.' : <Loader2 className="h-5 w-5 animate-spin" />}
        </div>
      )}
    </aside>
  );
}
