import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { NextResponse } from 'next/server';

const LIMIT = 20;
let limiter: Ratelimit | null = null;

function getLimiter(): Ratelimit | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    // local dev and ci can run without upstash; production must configure both variables
    if (process.env.NODE_ENV === 'production') throw new Error('Upstash Redis env vars are missing.');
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

export async function checkRateLimit(request: Request, scope: string): Promise<NextResponse | null> {
  const limiter = getLimiter();
  if (!limiter) return null;

  const result = await limiter.limit(`${scope}:${clientIp(request)}`);
  if (result.success) return null;

  const retryAfter = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
  return NextResponse.json(
    { error: `Rate limit reached: ${LIMIT} requests per minute. Try again in ${retryAfter}s.` },
    { status: 429, headers: { 'Retry-After': String(retryAfter) } },
  );
}
