import { getSupabase } from '@/lib/db/client';

const BUCKET = 'company-docs';

export type NewChunk = { content: string; embedding: number[]; pageNumber: number };

export async function savePdf(path: string, pdf: Buffer): Promise<void> {
  const { error } = await getSupabase().storage.from(BUCKET).upload(path, pdf, { contentType: 'application/pdf' });
  if (error) throw new Error(`Could not store pdf: ${error.message}`);
}

export async function createDocument(name: string): Promise<string> {
  const { data, error } = await getSupabase().from('documents').insert({ name }).select('id').single();
  if (error) throw new Error(`Could not save document: ${error.message}`);
  return data.id as string;
}

export async function saveChunks(documentId: string, chunks: NewChunk[]): Promise<void> {
  const rows = chunks.map(({ content, embedding, pageNumber }) => ({
    document_id: documentId,
    content,
    embedding,
    page_number: pageNumber,
  }));
  const { error } = await getSupabase().from('chunks').insert(rows);
  if (error) throw new Error(`Could not save chunks: ${error.message}`);
}
