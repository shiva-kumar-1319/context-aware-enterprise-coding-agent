'use client';

import { useState, type FormEvent } from 'react';
import { getBrowserSupabase } from '@/lib/db/client';

export function SignIn() {
  const [email, setEmail] = useState('');
  const [notice, setNotice] = useState('');
  const [sending, setSending] = useState(false);

  async function sendLink(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setNotice('Sending magic link...');
    try {
      const { error } = await getBrowserSupabase().auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: window.location.origin },
      });
      setNotice(error ? error.message : 'Check your email for the magic link, then open it in this browser.');
    } catch {
      setNotice('Could not reach the sign-in service. Please try again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="mt-8 max-w-md rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Sign in</h2>
      <p className="mt-2 text-sm text-slate-600">Use a magic link to upload documents and ask questions.</p>
      <form onSubmit={sendLink} className="mt-4 flex gap-2">
        <input
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@company.com"
          aria-label="Email"
          className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
        <button type="submit" disabled={sending} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {sending ? 'Sending…' : 'Send link'}
        </button>
      </form>
      {notice && <p className="mt-3 text-sm text-slate-600" role="status">{notice}</p>}
    </section>
  );
}
