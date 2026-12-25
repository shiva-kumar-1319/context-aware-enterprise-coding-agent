import { NextResponse } from 'next/server';
import { executePlan, forceFinalAnswer } from '@/lib/agent/executor';
import { planRequest } from '@/lib/agent/planner';
import type { AgentIteration, ExecutionResult } from '@/lib/agent/types';
import { retrieveChunks, toSources } from '@/lib/rag/retriever';

export const runtime = 'nodejs';
// three planner-executor rounds with tool calls can outlive the default route timeout
export const maxDuration = 60;

const MAX_ITERATIONS = 3;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { question?: unknown; request?: unknown } | null;
  const raw = body?.question ?? body?.request;
  const question = typeof raw === 'string' ? raw.trim() : '';
  if (!question || question.length > 2000) {
    return NextResponse.json({ error: 'Send a question between 1 and 2000 characters.' }, { status: 400 });
  }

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
