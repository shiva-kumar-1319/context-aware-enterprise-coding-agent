import type { SupabaseClient } from '@supabase/supabase-js';

type DocRow = { id: string; name: string; owner_id: string };
type ChunkRow = {
  id: string;
  document_id: string;
  owner_id: string;
  content: string;
  page_number: number;
  embedding: number[];
};

export function cosineDistance(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (!normA || !normB) return 1;
  return 1 - dot / Math.sqrt(normA * normB);
}

// eval runs offline against the real embedding and llm apis; this small store mirrors match_chunks and the tables
export function createEvalStore() {
  const documents: DocRow[] = [];
  const chunks: ChunkRow[] = [];
  let nextId = 1;

  const client = {
    storage: {
      from: () => ({
        upload: async () => ({ error: null }),
      }),
    },
    from(table: string) {
      if (table === 'documents') {
        return {
          insert(row: { name: string; owner_id: string }) {
            return {
              select() {
                return {
                  single: async () => {
                    const doc = { id: `doc-${nextId++}`, name: row.name, owner_id: row.owner_id };
                    documents.push(doc);
                    return { data: { id: doc.id }, error: null };
                  },
                };
              },
            };
          },
          select() {
            return {
              in: async (_column: string, ids: string[]) => ({
                data: documents.filter((doc) => ids.includes(doc.id)).map(({ id, name }) => ({ id, name })),
                error: null,
              }),
            };
          },
        };
      }
      if (table === 'chunks') {
        return {
          insert: async (rows: Omit<ChunkRow, 'id'>[]) => {
            for (const row of rows) chunks.push({ id: `chunk-${nextId++}`, ...row });
            return { error: null };
          },
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
    rpc: async (_name: string, params: { query_embedding: number[]; match_count: number }) => {
      const ranked = chunks
        .map((chunk) => ({
          id: chunk.id,
          document_id: chunk.document_id,
          content: chunk.content,
          page_number: chunk.page_number,
          distance: cosineDistance(chunk.embedding, params.query_embedding),
        }))
        .sort((a, b) => a.distance - b.distance)
        .slice(0, params.match_count);
      return { data: ranked, error: null };
    },
  };

  return { client: client as unknown as SupabaseClient };
}
