const MODEL = process.env.GEMINI_EMBED_MODEL ?? 'gemini-embedding-2';
const DIMENSIONS = 1536;
const BATCH_SIZE = 100;
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

export type EmbedTask = 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';

async function embedBatch(texts: string[], task: EmbedTask): Promise<number[][]> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is missing; add it to .env.local');

  const res = await fetch(`${ENDPOINT}/${MODEL}:batchEmbedContents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      requests: texts.map((text) => ({
        model: `models/${MODEL}`,
        content: { parts: [{ text }] },
        // 1536 keeps vectors aligned with the chunks.embedding column
        embedContentConfig: { taskType: task, outputDimensionality: DIMENSIONS },
      })),
    }),
  });
  if (!res.ok) throw new Error(`Gemini embeddings failed (${res.status}): ${await res.text()}`);

  const data = (await res.json()) as { embeddings?: { values: number[] }[] };
  const embeddings = data.embeddings ?? [];
  if (embeddings.length !== texts.length) throw new Error('Gemini returned an unexpected number of embeddings');
  return embeddings.map((embedding) => embedding.values);
}

async function embedBatchWithRetry(texts: string[], task: EmbedTask): Promise<number[][]> {
  try {
    return await embedBatch(texts, task);
  } catch {
    // one immediate retry absorbs transient rate limits and network blips
    return embedBatch(texts, task);
  }
}

export async function embedTexts(texts: string[], task: EmbedTask = 'RETRIEVAL_DOCUMENT'): Promise<number[][]> {
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    vectors.push(...(await embedBatchWithRetry(batch, task)));
  }
  return vectors;
}

export async function embedQuery(question: string): Promise<number[]> {
  const [vector] = await embedTexts([question], 'RETRIEVAL_QUERY');
  return vector;
}
