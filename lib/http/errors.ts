// Provider response bodies may include account details, prompts or infrastructure names.
export function publicError(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : '';
  if (message.startsWith('This pdf has no extractable text')) return 'This PDF needs selectable text. Run OCR before uploading.';
  if (/failed \(429\)/.test(message)) return 'The AI provider has reached its request limit. Please try again later.';
  if (message.startsWith('Gemini embeddings failed')) return 'Document search is temporarily unavailable. Please try again.';
  return fallback;
}
