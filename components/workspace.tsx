'use client';

import { useEffect, useState } from 'react';
import { Chat } from '@/components/chat';
import { ErrorBoundary } from '@/components/error-boundary';
import { SignIn } from '@/components/sign-in';
import { Upload } from '@/components/upload';
import { getBrowserSupabase } from '@/lib/db/client';

type AuthSession = { email: string; token: string } | null;
type SupabaseSession = { user: { email?: string }; access_token: string } | null;

function toSession(session: SupabaseSession): AuthSession {
  return session ? { email: session.user.email ?? 'signed-in user', token: session.access_token } : null;
}

export function Workspace() {
  const [session, setSession] = useState<AuthSession>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const supabase = getBrowserSupabase();
    supabase.auth.getSession().then(({ data }) => {
      setSession(toSession(data.session));
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(toSession(next));
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function signOut() {
    await getBrowserSupabase().auth.signOut();
    setSession(null);
  }

  if (!ready) {
    return <p className="mt-8 text-slate-600" role="status">Checking your session...</p>;
  }

  if (!session) return <SignIn />;

  return (
    <>
      <div className="mt-8 flex items-center justify-between text-sm text-slate-600">
        <span>Signed in as {session.email}</span>
        <button type="button" onClick={signOut} className="font-semibold text-slate-900 underline">
          Sign out
        </button>
      </div>
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">1. Add a document</h2>
          <ErrorBoundary name="Upload">
            <Upload token={session.token} />
          </ErrorBoundary>
        </section>
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">2. Ask with the documents</h2>
          <ErrorBoundary name="Chat">
            <Chat token={session.token} />
          </ErrorBoundary>
        </section>
      </div>
    </>
  );
}
