'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Loader2 } from 'lucide-react';
import { AuthCard, authButton, authInput, errorText } from '@/components/auth/AuthCard';
import { authService } from '@/services/auth.service';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/utils/cn';

/** The same rules as on the server */
const RULES: [string, RegExp][] = [
  ['At least 8 characters', /^.{8,}$/],
  ['An uppercase and a lowercase letter', /(?=.*[a-z])(?=.*[A-Z])/],
  ['A number', /\d/],
  ['One of ! @ # $ % ^ & *', /[!@#$%^&*]/],
];

export default function ResetPasswordPage() {
  const logout = useAuthStore((s) => s.logout);
  const [link, setLink] = useState<{ token: string; email: string } | null>();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [state, setState] = useState<'form' | 'saving' | 'done'>('form');
  const [error, setError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const token = params.get('token');
    const email = params.get('email');
    // Only known in the browser, after the page has loaded
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLink(token && email ? { token, email } : null);
    // The link must not stay in the address bar or the history
    if (token) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const strong = RULES.every(([, rule]) => rule.test(password));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== repeat) {
      setError('The two passwords are not the same.');
      return;
    }
    setState('saving');
    setError('');
    try {
      await authService.resetPassword(link!.email, link!.token, password);
      logout(); // somebody may still be logged in here
      setState('done');
    } catch (err) {
      setError(errorText(err));
      setState('form');
    }
  }

  if (link === undefined) return <AuthCard title="One moment" text="Reading your link." />;
  if (link === null)
    return (
      <AuthCard title="This link does not work" text="Please open the link from the email again, or ask for a new one.">
        <Link href="/forgot-password" className={authButton}>Ask for a new link</Link>
      </AuthCard>
    );
  if (state === 'done') return <AuthCard title="Password changed" text="You can log in with your new password now. All other devices have been logged out." />;

  return (
    <AuthCard title="Choose a new password" text={`For ${link.email}`}>
      <form onSubmit={submit} className="space-y-5">
        <input type="hidden" name="username" autoComplete="username" value={link.email} readOnly />
        <label className="block text-sm font-medium">
          New password
          <input type="password" required autoFocus autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={authInput} />
        </label>
        <ul className="space-y-1 text-sm">
          {RULES.map(([text, rule]) => {
            const ok = rule.test(password);
            return (
              <li key={text} className={cn('flex items-center gap-2', ok ? 'text-emerald-700' : 'text-[#5f5e5c]')}>
                <Check className={cn('h-3.5 w-3.5', !ok && 'opacity-25')} /> {text}
              </li>
            );
          })}
        </ul>
        <label className="block text-sm font-medium">
          Repeat the password
          <input type="password" required autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} className={authInput} />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error} {error.includes('link') && <Link href="/forgot-password" className="font-medium underline">New link</Link>}
          </p>
        )}
        <button type="submit" disabled={!strong || !repeat || state === 'saving'} className={authButton}>
          {state === 'saving' && <Loader2 className="h-4 w-4 animate-spin" />} Save the password
        </button>
      </form>
    </AuthCard>
  );
}
