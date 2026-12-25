import { NextResponse } from 'next/server';
import { ingestPdf } from '@/lib/rag/ingest';

// unpdf needs node apis, and a large pdf can outlive the default timeout
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') {
      return NextResponse.json({ error: 'Attach a pdf in the "file" form field.' }, { status: 400 });
    }
    if (file.type !== 'application/pdf') {
      return NextResponse.json({ error: 'Only pdf files are supported.' }, { status: 415 });
    }

    const document = await ingestPdf(file);
    return NextResponse.json(document, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Upload failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
