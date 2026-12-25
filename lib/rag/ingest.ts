import { extractText, getDocumentProxy } from 'unpdf';
import { createDocument, saveChunks, savePdf } from '@/lib/db/store';
import { chunkText } from '@/lib/rag/chunker';
import { embedTexts } from '@/lib/rag/embedder';

export type IngestedDocument = { id: string; name: string; pages: number; chunks: number };

async function extractPages(pdf: Buffer): Promise<string[]> {
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  const { text } = await extractText(doc, { mergePages: false });
  return text;
}

export async function ingestPdf(file: File): Promise<IngestedDocument> {
  const pdf = Buffer.from(await file.arrayBuffer());
  const pages = await extractPages(pdf);
  // chunk per page so every chunk knows the page it came from
  const chunks = pages.flatMap((page, index) =>
    chunkText(page).map((content) => ({ content, pageNumber: index + 1 })),
  );
  if (!chunks.length) throw new Error('This pdf has no extractable text; scanned pdfs need ocr first.');

  // embed before writing anything so a bad api key never leaves half-indexed rows
  const vectors = await embedTexts(chunks.map((chunk) => chunk.content));
  const id = await createDocument(file.name);
  await savePdf(`${id}.pdf`, pdf);
  await saveChunks(id, chunks.map((chunk, index) => ({ ...chunk, embedding: vectors[index] })));

  return { id, name: file.name, pages: pages.length, chunks: chunks.length };
}
