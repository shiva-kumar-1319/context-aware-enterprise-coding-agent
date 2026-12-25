import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// cached on the global object so dev hot reloads reuse one client instead of leaking them
const cache = globalThis as unknown as { supabase?: SupabaseClient };

export function getSupabase(): SupabaseClient {
  if (cache.supabase) return cache.supabase;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // prefer the service role key on the server; the anon key is only the day-one fallback
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) throw new Error('Supabase env vars are missing; check .env.local');

  cache.supabase = createClient(url, key, { auth: { persistSession: false } });
  return cache.supabase;
}
