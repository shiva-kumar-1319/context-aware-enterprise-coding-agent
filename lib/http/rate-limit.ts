import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { NextResponse } from 'next/server';

const LIMIT = 20;
let limiter: Ratelimit | null = null;

function getLimiter(): Ratelimit | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    if (url || token) throw new Error('Incomplete Upstash configuration');
    return null;
  }
  // in-memory maps fail on serverless because every instance has its own copy, so counters live in redis
  limiter ??= new Ratelimit({
    redis: new Redis({ url, token }),
    limiter: Ratelimit.slidingWindow(LIMIT, '60 s'),
    prefix: 'rate-limit',
  });
  return limiter;
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  // vercel sets x-forwarded-for; x-real-ip is a local or self-hosted fallback
  return forwarded || request.headers.get('x-real-ip')?.trim() || 'local';
}

const windows = new Map<string, number[]>();
export function localLimit(key: string, now: number) {
  const cutoff = now - 60000;
  if (!windows.has(key) && windows.size >= 5000) {
    for (const [id, times] of windows.entries()) {
      if (times[times.length - 1] <= cutoff) windows.delete(id);
    }
    if (windows.size >= 5000) return { success: false, reset: now + 60000 };
  }
  const hits = (windows.get(key) ?? []).filter(time => time > cutoff);
  const success = hits.length < LIMIT;
  if (success) hits.push(now);
  windows.set(key, hits);
  return { success, reset: hits[0] + 60000 };
}

export async function checkRateLimit(request: Request, scope: string): Promise<NextResponse | null> {
  const limiter = getLimiter();
  const key = `${scope}:${clientIp(request)}`;
  const result = limiter ? await limiter.limit(key) : localLimit(key, Date.now());
  if (result.success) return null;

  const retryAfter = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
  return NextResponse.json(
    { error: `Rate limit reached: ${LIMIT} requests per minute. Try again in ${retryAfter}s.` },
    { status: 429, headers: { 'Retry-After': String(retryAfter) } },
  );
}
