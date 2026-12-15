'use client';

import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Inbox, Loader2, Mail, Phone } from 'lucide-react';
import { toast } from 'sonner';
import { Pagination } from '@/components/ui/Pagination';
import { contactService, type ContactRequest, type RequestStatus } from '@/services/contact.service';
import { cn } from '@/utils/cn';

const PAGE_SIZE = 20;
const STATUS: Record<RequestStatus, string> = { new: 'New', contacted: 'Contacted', closed: 'Closed' };

function RequestCard({ request: r }: { request: ContactRequest }) {
  const qc = useQueryClient();
  const [note, setNote] = useState(r.note ?? '');
  const save = useMutation({
    mutationFn: (status: RequestStatus) => contactService.update(r.uuid, { status, note: note.trim() || null }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['contact-requests'] });
      toast.success('Saved');
    },
    onError: () => toast.error('The request could not be saved'),
  });
  const about = [r.business_type, r.branch_count && `${r.branch_count} branch${r.branch_count > 1 ? 'es' : ''}`].filter(Boolean).join(', ');

  return (
    <li className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-bold">{r.business_name}</p>
          <p className="text-sm text-muted-foreground">{r.name}{about && ` · ${about}`}</p>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-primary">{r.request_type === 'demo' ? 'Demo' : 'Application'}</span>
          <span className="text-muted-foreground">{new Date(r.created_at).toLocaleString()}</span>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <a className="inline-flex items-center gap-1.5 hover:underline" href={`mailto:${r.email}`}><Mail className="h-3.5 w-3.5" /> {r.email}</a>
        <a className="inline-flex items-center gap-1.5 hover:underline" href={`tel:${r.phone}`}><Phone className="h-3.5 w-3.5" /> {r.phone}</a>
      </div>
      {r.message && <p className="mt-3 whitespace-pre-line rounded-xl bg-muted/50 p-3 text-sm">{r.message}</p>}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
          aria-label={`Note for ${r.business_name}`} placeholder="Note" maxLength={500} value={note}
          onChange={(e) => setNote(e.target.value)} onBlur={() => note.trim() !== (r.note ?? '') && save.mutate(r.status)}
          className="h-10 flex-1 rounded-xl border border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
        <select
          aria-label={`Status of ${r.business_name}`} value={r.status} disabled={save.isPending}
          onChange={(e) => save.mutate(e.target.value as RequestStatus)}
          className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-semibold"
        >
          {Object.entries(STATUS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
    </li>
  );
}

/** Demo and application requests of the public page. */
export default function RequestsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<RequestStatus | ''>('');
  const { data, isLoading, isError } = useQuery({
    queryKey: ['contact-requests', page, status],
    queryFn: () => contactService.list({ page, limit: PAGE_SIZE, status: status || undefined }),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-8">
      <div>
        <h1 className="font-display text-3xl font-bold">Requests</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          People who asked for a demo or the application on the website{data ? `. ${data.open} not answered yet` : ''}.
        </p>
      </div>
      <div className="flex gap-1.5" role="group" aria-label="Filter by status">
        {(['', 'new', 'contacted', 'closed'] as const).map((s) => (
          <button
            key={s} aria-pressed={status === s} onClick={() => { setStatus(s); setPage(1); }}
            className={cn('rounded-full border px-3 py-1.5 text-sm font-medium', status === s ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted')}
          >
            {s ? STATUS[s] : 'All'}
          </button>
        ))}
      </div>
      {isLoading ? (
        <Loader2 className="mx-auto my-16 h-6 w-6 animate-spin text-muted-foreground" />
      ) : isError ? (
        <p className="py-16 text-center text-sm text-destructive">The requests could not be loaded.</p>
      ) : !data?.requests.length ? (
        <div className="rounded-2xl border-2 border-dashed border-border/60 py-16 text-center text-sm text-muted-foreground">
          <Inbox className="mx-auto mb-3 h-10 w-10 opacity-30" /> No requests here.
        </div>
      ) : (
        <>
          <ul className="space-y-3">{data.requests.map((r) => <RequestCard key={r.uuid} request={r} />)}</ul>
          <Pagination page={page} limit={PAGE_SIZE} total={data.meta.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}
