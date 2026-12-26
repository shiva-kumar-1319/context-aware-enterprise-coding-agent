import { ingestPdf } from '@/lib/rag/ingest';
import { RUNBOOK_PAGES } from './eval-runbook';
import { makePdf } from './pdf-writer';

// build a 30-page benchmark pdf by combining overlapping runbook content so each page yields a few chunks
export function benchmarkPages(): string[] {
  return Array.from({ length: 30 }, (_, index) =>
    Array.from({ length: 4 }, (_unused, offset) => RUNBOOK_PAGES[(index + offset) % RUNBOOK_PAGES.length]).join('\n'),
  );
}

export async function measureIndexing(client: Parameters<typeof ingestPdf>[1]): Promise<{
  pages: number;
  chunks: number;
  seconds: number;
  chunksPerSecond: number;
}> {
  const pdf = Uint8Array.from(makePdf(benchmarkPages()));
  const file = new File([pdf], 'benchmark-30-pages.pdf', { type: 'application/pdf' });
  const start = performance.now();
  const result = await ingestPdf(file, client, 'eval-benchmark');
  const seconds = (performance.now() - start) / 1000;
  return {
    pages: result.pages,
    chunks: result.chunks,
    seconds,
    chunksPerSecond: result.chunks / seconds,
  };
}
