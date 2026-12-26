import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { getSupabase, getSupabaseForToken } from '@/lib/db/client';

type Auth = { supabase: SupabaseClient; userId: string };

export async function requireUser(request: Request): Promise<Auth | NextResponse> {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!token) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

  // validate the bearer token before querying data so rls always sees a real auth.uid()
  const { data, error } = await getSupabase().auth.getUser(token);
  if (error || !data.user) {
    return NextResponse.json({ error: 'Your session expired. Sign in again.' }, { status: 401 });
  }
  return { supabase: getSupabaseForToken(token), userId: data.user.id };
}
