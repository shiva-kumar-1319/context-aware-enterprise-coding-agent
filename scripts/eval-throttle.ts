const GROQ_HOST = 'api.groq.com';

function urlOf(input: string | URL | Request): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

// pace eval's groq calls so a free-tier 10 requests/minute limit does not abort a long agent run
export function throttleGroq(): void {
  const interval = Math.max(0, Number(process.env.EVAL_GROQ_INTERVAL_MS ?? 6400));
  if (!interval) return;
  const original = globalThis.fetch;
  let nextStart = 0;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    if (urlOf(input).includes(GROQ_HOST)) {
      const now = Date.now();
      const wait = Math.max(0, nextStart - now);
      nextStart = Math.max(now, nextStart) + interval;
      if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    }
    return original(input, init);
  }) as typeof fetch;
}
