const MAX_ATTEMPTS = 3;
const MAX_DELAY_MS = 15_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function retryDelay(res: Response, detail: string): number {
  const header = Number(res.headers.get('retry-after'));
  const match = /(?:try again in |"retryDelay":\s*")([\d.]+)s/i.exec(detail);
  const seconds = header > 0 ? header : match ? Number(match[1]) : 2;
  // cap the wait so a bad retry-after header cannot hold a request open forever
  return (seconds > 0 ? seconds : 2) * 1000 + 500;
}

export async function fetchWithRetry(url: string, init: RequestInit, retryQuota = true): Promise<{ res: Response; detail: string }> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const res = await fetch(url, init);
    if (res.ok) return { res, detail: '' };

    const detail = await res.text();
    if (res.status === 429 && !retryQuota) return { res, detail };
    if ((res.status !== 429 && res.status < 500) || attempt === MAX_ATTEMPTS) return { res, detail };
    // honor the provider's retry-after hint on 429 and 5xx instead of hammering the api
    const delay = retryDelay(res, detail);
    if (delay > MAX_DELAY_MS) return { res, detail };
    await sleep(delay);
  }
  throw new Error('Request failed after retries.');
}
