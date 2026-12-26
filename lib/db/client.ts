import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// cached on the global object so dev hot reloads reuse one client instead of leaking them
const cache = globalThis as unknown as { supabase?: SupabaseClient; browser?: SupabaseClient };

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Supabase env vars are missing; check .env.local');
  return { url, key };
}

export function getSupabase(): SupabaseClient {
  if (cache.supabase) return cache.supabase;
  const { url, key } = config();
  cache.supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return cache.supabase;
}

export function getSupabaseForToken(token: string): SupabaseClient {
  const { url, key } = config();
  // send the user's jwt with every request so postgres rls checks auth.uid() for us
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

export function getBrowserSupabase(): SupabaseClient {
  if (cache.browser) return cache.browser;
  const { url, key } = config();
  cache.browser = createClient(url, key);
  return cache.browser;
}
