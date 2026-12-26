import type { SupabaseClient } from '@supabase/supabase-js';

const BUCKET = 'company-docs';

export type NewChunk = { content: string; embedding: number[]; pageNumber: number };

export async function savePdf(supabase: SupabaseClient, path: string, pdf: Buffer): Promise<void> {
  const { error } = await supabase.storage.from(BUCKET).upload(path, pdf, { contentType: 'application/pdf' });
  if (error) throw new Error(`Could not store pdf: ${error.message}`);
}

export async function createDocument(
  supabase: SupabaseClient,
  ownerId: string,
  name: string,
): Promise<string> {
  const { data, error } = await supabase
    .from('documents')
    .insert({ name, owner_id: ownerId })
    .select('id')
    .single();
  if (error) throw new Error(`Could not save document: ${error.message}`);
  return data.id as string;
}

export async function saveChunks(
  supabase: SupabaseClient,
  ownerId: string,
  documentId: string,
  chunks: NewChunk[],
): Promise<void> {
  const rows = chunks.map(({ content, embedding, pageNumber }) => ({
    owner_id: ownerId,
    document_id: documentId,
    content,
    embedding,
    page_number: pageNumber,
  }));
  const { error } = await supabase.from('chunks').insert(rows);
  if (error) throw new Error(`Could not save chunks: ${error.message}`);
}
