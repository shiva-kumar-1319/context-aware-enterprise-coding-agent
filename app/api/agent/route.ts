import { NextResponse } from 'next/server';
import { executePlan, forceFinalAnswer } from '@/lib/agent/executor';
import { planRequest } from '@/lib/agent/planner';
import type { AgentIteration, ExecutionResult } from '@/lib/agent/types';
import { checkRateLimit } from '@/lib/http/rate-limit';
import { agentSchema, firstIssue } from '@/lib/http/schemas';
import { retrieveChunks, toSources } from '@/lib/rag/retriever';

export const runtime = 'nodejs';
// three planner-executor rounds with tool calls can outlive the default route timeout
export const maxDuration = 60;

const MAX_ITERATIONS = 3;

export async function POST(request: Request) {
  const limited = checkRateLimit(request, 'agent');
  if (limited) return limited;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Send a json object with a question.' }, { status: 400 });
  }
  const parsed = agentSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: firstIssue(parsed.error) }, { status: 400 });
  const question = parsed.data.question ?? parsed.data.request ?? '';

  try {
    const chunks = await retrieveChunks(question);
    const iterations: AgentIteration[] = [];
    let notes = '';
    let final: ExecutionResult | null = null;

    for (let round = 1; round <= MAX_ITERATIONS; round++) {
      const plan = await planRequest(question, chunks, notes);
      const result = await executePlan(question, chunks, plan, notes);
      iterations.push({ iteration: round, steps: plan.steps, status: result.status, notes: result.notes });
      notes = [notes, result.notes].filter(Boolean).join('\n').slice(-1500);
      if (result.status === 'done') {
        final = result;
        break;
      }
    }

    if (!final) {
      // the round limit was reached without completion, so stop planning and force a final answer now
      const trail = iterations
        .map(
          (item) =>
            `Round ${item.iteration} (${item.status}):\n${item.steps
              .map((step) => `- ${step.action}: ${step.detail}`)
              .join('\n')}\nNotes: ${item.notes ?? 'none'}`,
        )
        .join('\n\n');
      final = await forceFinalAnswer(question, chunks, trail);
      iterations.push({
        iteration: MAX_ITERATIONS + 1,
        steps: [],
        status: 'forced',
        notes: 'Iteration limit reached; final answer forced.',
      });
    }

    return NextResponse.json({
      answer: final.answer,
      code: final.code,
      sources: toSources(chunks),
      iterations,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Agent request failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
