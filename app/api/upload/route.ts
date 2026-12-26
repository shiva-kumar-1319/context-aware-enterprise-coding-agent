import { publicError } from '@/lib/http/errors';
import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/http/auth';
import { firstIssue, uploadSchema } from '@/lib/http/schemas';
import { ingestPdf } from '@/lib/rag/ingest';

// pdf-parse needs node apis, and a large pdf can outlive the default timeout
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;

  try {
    const form = await request.formData().catch(() => null);
    const parsed = uploadSchema.safeParse({ file: form?.get('file') });
    if (!parsed.success) {
      const error = firstIssue(parsed.error);
      const status = error === 'Only pdf files are supported.' ? 415 : error.includes('4 MB') ? 413 : 400;
      return NextResponse.json({ error }, { status });
    }
    const document = await ingestPdf(parsed.data.file, auth.supabase, auth.userId);
    return NextResponse.json(document, { status: 201 });
  } catch (error) {
    const message = publicError(error, 'Upload failed.');
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
