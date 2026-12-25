import { z } from 'zod';

const questionText = z
  .string({ error: 'Send a question between 1 and 2000 characters.' })
  .trim()
  .min(1, 'Send a question between 1 and 2000 characters.')
  .max(2000, 'Send a question between 1 and 2000 characters.');

export const chatSchema = z.object({ question: questionText });

export const agentSchema = z
  .object({ question: questionText.optional(), request: questionText.optional() })
  .refine((value) => value.question || value.request, {
    message: 'Send a question between 1 and 2000 characters.',
  });

// vercel rejects request bodies over ~4.5 mb, so keep uploads under 4 mb to leave room for multipart overhead
export const MAX_PDF_BYTES = 4 * 1024 * 1024;

export const uploadSchema = z.object({
  file: z
    .instanceof(File, { message: 'Attach a pdf in the "file" form field.' })
    .refine((file) => file.type === 'application/pdf', 'Only pdf files are supported.')
    .refine((file) => file.size > 0, 'The pdf is empty.')
    .refine((file) => file.size <= MAX_PDF_BYTES, 'Pdf must be 4 MB or smaller.'),
});

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Invalid request.';
}
