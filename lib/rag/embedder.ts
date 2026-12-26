import { fetchWithRetry } from '@/lib/http/retry';

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const DIMENSIONS = 768;
const BATCH_SIZE = 100;

export type EmbedTask = 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';

async function embedBatch(texts: string[], task: EmbedTask): Promise<number[][]> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is missing; add it to .env.local');
  const model = process.env.GEMINI_EMBED_MODEL?.trim() || 'gemini-embedding-2';

  const { res, detail } = await fetchWithRetry(`${ENDPOINT}/${model}:batchEmbedContents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      requests: texts.map((text) => ({
        model: `models/${model}`,
        content: { parts: [{ text }] },
        // keep vectors aligned with the 768-dim pgvector column
        embedContentConfig: { taskType: task, outputDimensionality: DIMENSIONS },
      })),
    }),
  });
  if (!res.ok) throw new Error(`Gemini embeddings failed (${res.status}): ${detail}`);

  const data = (await res.json()) as { embeddings?: { values: number[] }[] };
  const embeddings = data.embeddings ?? [];
  if (embeddings.length !== texts.length) throw new Error('Gemini returned an unexpected number of embeddings');
  return embeddings.map((embedding) => embedding.values);
}

export async function embedTexts(texts: string[], task: EmbedTask = 'RETRIEVAL_DOCUMENT'): Promise<number[][]> {
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    vectors.push(...(await embedBatch(texts.slice(i, i + BATCH_SIZE), task)));
  }
  return vectors;
}

export async function embedQuery(question: string): Promise<number[]> {
  const [vector] = await embedTexts([question], 'RETRIEVAL_QUERY');
  return vector;
}
