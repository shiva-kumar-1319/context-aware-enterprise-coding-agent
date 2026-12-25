import { NextResponse } from 'next/server';
import { answerQuestion } from '@/lib/ai/groq';
import { retrieveChunks, toSources } from '@/lib/rag/retriever';

export const runtime = 'nodejs';

const NO_CONTEXT =
  "I couldn't find anything about that in the uploaded documents. Try uploading a pdf or rephrasing the question.";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { question?: unknown } | null;
  const question = typeof body?.question === 'string' ? body.question.trim() : '';
  if (!question || question.length > 2000) {
    return NextResponse.json({ error: 'Send a question between 1 and 2000 characters.' }, { status: 400 });
  }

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
