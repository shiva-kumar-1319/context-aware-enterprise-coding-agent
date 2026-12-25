import { getSupabase } from '@/lib/db/client';
import { embedQuery } from '@/lib/rag/embedder';

export type RetrievedChunk = {
  id: string;
  documentId: string;
  documentName: string;
  content: string;
  pageNumber: number;
  similarity: number;
};

export type Source = { documentId: string; documentName: string; page: number };

type MatchRow = {
  id: string;
  document_id: string;
  document_name: string;
  content: string;
  page_number: number;
  similarity: number;
};

const TOP_K = 5;

export async function retrieveChunks(question: string): Promise<RetrievedChunk[]> {
  const embedding = await embedQuery(question);
  const { data, error } = await getSupabase().rpc('match_chunks', {
    query_embedding: embedding,
    match_count: TOP_K,
  });
  if (error) throw new Error(`Chunk search failed: ${error.message}`);

  return ((data ?? []) as MatchRow[]).map((row) => ({
    id: row.id,
    documentId: row.document_id,
    documentName: row.document_name,
    content: row.content,
    pageNumber: row.page_number,
    similarity: row.similarity,
  }));
}

// several chunks from one page collapse into a single citation
export function toSources(chunks: RetrievedChunk[]): Source[] {
  const seen = new Map<string, Source>();
  for (const chunk of chunks) {
    const key = `${chunk.documentId}:${chunk.pageNumber}`;
    if (!seen.has(key)) {
      seen.set(key, { documentId: chunk.documentId, documentName: chunk.documentName, page: chunk.pageNumber });
    }
  }
  return [...seen.values()];
}
