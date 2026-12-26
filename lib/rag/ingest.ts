import type { SupabaseClient } from '@supabase/supabase-js';
import { createDocument, saveChunks, savePdf } from '@/lib/db/store';
import { chunkText } from '@/lib/rag/chunker';
import { embedTexts } from '@/lib/rag/embedder';
import { extractPages } from '@/lib/rag/pdf';

export type IngestedDocument = { id: string; name: string; pages: number; chunks: number };

export function chunkPages(pages: string[]): { content: string; pageNumber: number }[] {
  // chunk per page so every chunk knows the page it came from
  return pages.flatMap((page, index) =>
    chunkText(page).map((content) => ({ content, pageNumber: index + 1 })),
  );
}

export async function ingestPdf(
  file: File,
  supabase: SupabaseClient,
  ownerId: string,
): Promise<IngestedDocument> {
  const pdf = Buffer.from(await file.arrayBuffer());
  const pages = await extractPages(pdf);
  const chunks = chunkPages(pages);
  if (!chunks.length) throw new Error('This pdf has no extractable text; scanned pdfs need ocr first.');

  // embed before writing anything so a bad api key never leaves half-indexed rows
  const vectors = await embedTexts(chunks.map((chunk) => chunk.content));
  const id = await createDocument(supabase, ownerId, file.name);
  await savePdf(supabase, `${ownerId}/${id}.pdf`, pdf);
  await saveChunks(supabase, ownerId, id, chunks.map((chunk, index) => ({ ...chunk, embedding: vectors[index] })));

  return { id, name: file.name, pages: pages.length, chunks: chunks.length };
}
