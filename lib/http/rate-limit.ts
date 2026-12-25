import { NextResponse } from 'next/server';

const LIMIT = 20;
const WINDOW_MS = 60_000;
const MAX_KEYS = 5000;

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  // vercel sets x-forwarded-for; x-real-ip is a local / self-hosted fallback
  return forwarded || request.headers.get('x-real-ip')?.trim() || 'local';
}

function prune(now: number) {
  if (buckets.size < MAX_KEYS) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
  // never let a busy server grow the map forever; old windows can be dropped
  if (buckets.size >= MAX_KEYS) buckets.clear();
}

// in-memory counter per serverless instance; good enough for casual abuse, not a distributed quota
export function checkRateLimit(request: Request, scope: string): NextResponse | null {
  const now = Date.now();
  prune(now);
  const key = `${scope}:${clientIp(request)}`;
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return null;
  }
  if (bucket.count >= LIMIT) {
    const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    return NextResponse.json(
      { error: `Rate limit reached: ${LIMIT} requests per minute. Try again in ${retryAfter}s.` },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } },
    );
  }
  bucket.count += 1;
  return null;
}
