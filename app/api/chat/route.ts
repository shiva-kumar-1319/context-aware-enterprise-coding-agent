import { publicError } from '@/lib/http/errors';
import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/http/auth';
import { checkRateLimit } from '@/lib/http/rate-limit';
import { chatSchema, firstIssue } from '@/lib/http/schemas';
import { formatSse } from '@/lib/http/sse';
import { streamAnswer } from '@/lib/rag/answer';
import { retrieveChunks, toSources } from '@/lib/rag/retriever';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const limited = await checkRateLimit(request, 'chat');
  if (limited) return limited;
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Send a json object with a question.' }, { status: 400 });
  }
  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: firstIssue(parsed.error) }, { status: 400 });
  const question = parsed.data.question;

  let chunks;
  try {
    chunks = await retrieveChunks(question, auth.supabase);
  } catch (error) {
    const message = publicError(error, 'Chat request failed.');
    return NextResponse.json({ error: message }, { status: 500 });
  }

  const sources = toSources(chunks);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        await streamAnswer(question, chunks, (token) => controller.enqueue(formatSse('token', { token })));
        controller.enqueue(formatSse('final', { sources }));
      } catch (error) {
        const message = publicError(error, 'Chat request failed.');
        controller.enqueue(formatSse('error', { error: message }));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
