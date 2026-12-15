'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  page: number;
  limit: number;
  total: number;
  onPage: (page: number) => void;
}

/** "Showing x–y of z" with previous/next, for lists paged by the server. */
export function Pagination({ page, limit, total, onPage }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (total <= limit) return null;
  const btn =
    'w-8 h-8 rounded-lg border border-border/40 flex items-center justify-center hover:bg-muted/60 disabled:opacity-30 transition-colors';
  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-border/30 text-xs text-muted-foreground">
      <span>
        Showing {((page - 1) * limit + 1).toLocaleString()}–{Math.min(page * limit, total).toLocaleString()} of{' '}
        {total.toLocaleString()}
      </span>
      <div className="flex items-center gap-2">
        <button aria-label="Previous page" onClick={() => onPage(page - 1)} disabled={page <= 1} className={btn}>
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <span className="font-bold">
          {page} / {pages}
        </span>
        <button aria-label="Next page" onClick={() => onPage(page + 1)} disabled={page >= pages} className={btn}>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
