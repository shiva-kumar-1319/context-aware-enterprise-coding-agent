import { publicError } from '@/lib/http/errors';
import { NextResponse } from 'next/server';
import { runAgent } from '@/lib/agent/run';
import { requireUser } from '@/lib/http/auth';
import { checkRateLimit } from '@/lib/http/rate-limit';
import { agentSchema, firstIssue } from '@/lib/http/schemas';
import { retrieveChunks, toSources } from '@/lib/rag/retriever';

export const runtime = 'nodejs';
// three planner-executor rounds with tool calls can outlive the default route timeout
export const maxDuration = 60;

export async function POST(request: Request) {
  const limited = await checkRateLimit(request, 'agent');
  if (limited) return limited;
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Send a json object with a question.' }, { status: 400 });
  }
  const parsed = agentSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: firstIssue(parsed.error) }, { status: 400 });
  const question = parsed.data.question ?? parsed.data.request ?? '';

  try {
    const chunks = await retrieveChunks(question, auth.supabase);
    const { final, iterations } = await runAgent(question, chunks, auth.userId);
    return NextResponse.json({
      answer: final.answer,
      code: final.code,
      sources: toSources(chunks),
      iterations,
    });
  } catch (error) {
    const message = publicError(error, 'Agent request failed.');
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
