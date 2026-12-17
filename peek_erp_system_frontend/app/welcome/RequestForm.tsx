'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { PLAN_CHOSEN } from './PricingCards';
import { contactService, type RequestType } from '@/services/contact.service';

const TYPES: { value: RequestType; label: string; text: string }[] = [
  { value: 'demo', label: 'Ask for a demo', text: 'We show you the system and answer your questions.' },
  { value: 'application', label: 'Request the application', text: 'We set PeekERP up for your business.' },
];

const input =
  'mt-1.5 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-base focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/15';

export function RequestForm() {
  const [type, setType] = useState<RequestType>('demo');
  const [state, setState] = useState<'form' | 'sending' | 'sent'>('form');
  const [error, setError] = useState('');
  const message = useRef<HTMLTextAreaElement>(null);

  // The buttons on the page link to #demo and #application
  useEffect(() => {
    const read = () => {
      const wanted = window.location.hash.slice(1);
      if (wanted === 'demo' || wanted === 'application') setType(wanted);
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  // A plan chosen in the price list becomes the first line of the message
  useEffect(() => {
    const note = (e: Event) => {
      setType('application');
      if (!message.current) return;
      const own = message.current.value.replace(/^Plan: .*\n?/, '');
      message.current.value = `Plan: ${(e as CustomEvent<string>).detail}\n${own}`;
    };
    window.addEventListener(PLAN_CHOSEN, note);
    return () => window.removeEventListener(PLAN_CHOSEN, note);
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setState('sending');
    setError('');
    try {
      await contactService.send({ ...data, branch_count: Number(data.branch_count) || null, request_type: type });
      setState('sent');
    } catch (err) {
      setError((err as Error).message);
      setState('form');
    }
  }

  return (
    <section id="application" className="scroll-mt-10 py-20 md:py-28">
      <div id="demo" className="mx-auto grid max-w-6xl scroll-mt-28 gap-12 px-4 sm:px-6 md:grid-cols-[1fr_1.2fr]">
        <div>
          <h2 className="font-display text-3xl font-bold tracking-tight text-balance sm:text-4xl">See it with your own eyes</h2>
          <p className="mt-5 text-lg leading-relaxed text-muted-foreground">Tell us a little about your business. We will call or write to you.</p>
          <p className="mt-5 text-sm text-muted-foreground">We use your details only to answer this request.</p>
        </div>

        {state === 'sent' ? (
          <div role="status" className="flex flex-col items-start justify-center rounded-2xl border border-border bg-card p-8">
            <CheckCircle2 className="h-10 w-10 text-success" />
            <p className="mt-4 font-display text-2xl font-bold">Thank you, we have your request.</p>
            <p className="mt-2 text-muted-foreground">We will contact you soon.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="rounded-2xl border border-border bg-card p-5 shadow-xl shadow-primary/5 sm:p-8">
            <fieldset className="grid gap-2.5 sm:grid-cols-2">
              <legend className="sr-only">What would you like?</legend>
              {TYPES.map((t) => (
                <label key={t.value} className="cursor-pointer rounded-xl border border-border p-3.5 has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-3 has-focus-visible:ring-primary/20">
                  <span className="flex items-center gap-2.5 font-semibold">
                    <input type="radio" name="request_type" value={t.value} checked={type === t.value} onChange={() => setType(t.value)} className="h-4 w-4 accent-primary" />
                    {t.label}
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">{t.text}</span>
                </label>
              ))}
            </fieldset>

            <div className="mt-6 grid gap-4 text-sm font-semibold sm:grid-cols-2">
              <label>Your name<input name="name" required minLength={2} maxLength={100} autoComplete="name" className={input} /></label>
              <label>Business name<input name="business_name" required minLength={2} maxLength={150} autoComplete="organization" className={input} /></label>
              <label>Email<input name="email" type="email" required maxLength={150} autoComplete="email" className={input} /></label>
              <label>Phone<input name="phone" type="tel" required pattern="[+0-9][0-9 \(\)\-]{6,23}" title="For example +94 77 123 4567" autoComplete="tel" className={input} /></label>
              <label>
                Kind of business
                <select name="business_type" defaultValue="" className={input}>
                  <option value="">Choose, if you like</option>
                  {['Supermarket or grocery', 'Electronics and home', 'Clothing', 'Pharmacy', 'Hardware', 'Wholesale', 'Other'].map((b) => <option key={b}>{b}</option>)}
                </select>
              </label>
              <label>Number of branches<input name="branch_count" type="number" min={1} max={10000} inputMode="numeric" className={input} /></label>
              <label className="sm:col-span-2">Anything we should know?<textarea ref={message} name="message" rows={3} maxLength={1000} className={input} /></label>
            </div>
            {/* Invisible to people; programs that fill in every field give themselves away */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
              <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
            </div>

            {error && <p role="alert" className="mt-4 text-sm font-medium text-destructive">{error}</p>}
            <button type="submit" disabled={state === 'sending'} className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              {state === 'sending' && <Loader2 className="h-4 w-4 animate-spin" />}
              {type === 'demo' ? 'Ask for a demo' : 'Request the application'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
