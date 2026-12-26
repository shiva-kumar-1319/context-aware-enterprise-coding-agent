import type { SupabaseClient } from '@supabase/supabase-js';
import { embedQuery } from '@/lib/rag/embedder';

export type RetrievedChunk = {
  id: string;
  documentId: string;
  documentName: string;
  content: string;
  pageNumber: number;
  distance: number;
};

export type Source = { documentId: string; documentName: string; page: number };

type MatchRow = {
  id: string;
  document_id: string;
  content: string;
  page_number: number;
  distance: number;
};

const TOP_K = 5;
const MAX_DISTANCE = 0.35;

export async function retrieveChunks(question: string, supabase: SupabaseClient): Promise<RetrievedChunk[]> {
  const embedding = await embedQuery(question);
  const { data, error } = await supabase.rpc('match_chunks', {
    query_embedding: embedding,
    match_count: TOP_K,
  });
  if (error) throw new Error(`Chunk search failed: ${error.message}`);

  // match_chunks returns cosine distance, so keep only close matches and let weak questions fall back
  const rows = ((data ?? []) as MatchRow[]).filter((row) => Number(row.distance) < MAX_DISTANCE);
  if (!rows.length) return [];

  const documentIds = [...new Set(rows.map((row) => row.document_id))];
  const names = new Map<string, string>();
  const { data: documents, error: documentsError } = await supabase
    .from('documents')
    .select('id,name')
    .in('id', documentIds);
  if (documentsError) throw new Error(`Could not load document names: ${documentsError.message}`);
  for (const document of documents ?? []) names.set(document.id, document.name);

  return rows.map((row) => ({
    id: row.id,
    documentId: row.document_id,
    documentName: names.get(row.document_id) ?? 'Unknown document',
    content: row.content,
    pageNumber: row.page_number,
    distance: Number(row.distance),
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
