const DEFAULT_SIZE = 500;
const DEFAULT_OVERLAP = 50;

// words stand in for tokens; close enough for chunk sizing and keeps us dependency free
const words = (text: string) => text.match(/\S+/g) ?? [];

export function chunkText(text: string, size = DEFAULT_SIZE, overlap = DEFAULT_OVERLAP): string[] {
  if (overlap >= size) throw new Error('overlap must be smaller than chunk size');

  const tokens = words(text);
  const chunks: string[] = [];

  for (let start = 0; start < tokens.length; start += size - overlap) {
    chunks.push(tokens.slice(start, start + size).join(' '));
    if (start + size >= tokens.length) break;
  }

  return chunks;
}
