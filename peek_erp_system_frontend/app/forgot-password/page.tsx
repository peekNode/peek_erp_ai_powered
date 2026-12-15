'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthCard, authButton, authInput, errorText } from '@/components/auth/AuthCard';
import { authService } from '@/services/auth.service';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'form' | 'sending' | 'sent'>('form');
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState('sending');
    setError('');
    try {
      await authService.forgotPassword(email.trim());
      setState('sent');
    } catch (err) {
      setError(errorText(err));
      setState('form');
    }
  }

  if (state === 'sent')
    return (
      <AuthCard
        title="Check your email"
        text={`If ${email.trim()} has an account, you will get a link to choose a new password. It works for 60 minutes. Nothing there? Look in the spam folder, or ask your administrator.`}
      />
    );

  return (
    <AuthCard title="Forgot your password?" text="Enter the email you log in with. We send you a link to choose a new password.">
      <form onSubmit={submit} className="space-y-5">
        <label className="block text-sm font-medium">
          Email
          <input type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={authInput} />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={state === 'sending'} className={authButton}>
          {state === 'sending' && <Loader2 className="h-4 w-4 animate-spin" />} Send the link
        </button>
      </form>
    </AuthCard>
  );
}
