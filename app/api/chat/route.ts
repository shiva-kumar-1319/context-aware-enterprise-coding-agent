import { NextResponse } from 'next/server';
import { answerQuestion } from '@/lib/ai/groq';
import { checkRateLimit } from '@/lib/http/rate-limit';
import { chatSchema, firstIssue } from '@/lib/http/schemas';
import { retrieveChunks, toSources } from '@/lib/rag/retriever';

export const runtime = 'nodejs';

const NO_CONTEXT =
  "I couldn't find anything about that in the uploaded documents. Try uploading a pdf or rephrasing the question.";

export async function POST(request: Request) {
  const limited = checkRateLimit(request, 'chat');
  if (limited) return limited;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Send a json object with a question.' }, { status: 400 });
  }
  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: firstIssue(parsed.error) }, { status: 400 });
  const question = parsed.data.question;

  try {
    const chunks = await retrieveChunks(question);
    if (!chunks.length) return NextResponse.json({ answer: NO_CONTEXT, sources: [] });

    const answer = await answerQuestion(question, chunks);
    return NextResponse.json({ answer, sources: toSources(chunks) });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Chat request failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
