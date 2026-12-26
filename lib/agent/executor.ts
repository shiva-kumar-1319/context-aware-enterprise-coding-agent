import { formatChunks, formatPlan } from '@/lib/agent/context';
import { FORCE_PROMPT, FORMATTER_PROMPT } from '@/lib/agent/prompts';
import { parseResult } from '@/lib/agent/result';
import { runToolTurns } from '@/lib/agent/tool-loop';
import type { ExecutionResult, Plan } from '@/lib/agent/types';
import { chatJson } from '@/lib/llm/client';
import type { RetrievedChunk } from '@/lib/rag/retriever';

export async function executePlan(
  request: string,
  chunks: RetrievedChunk[],
  plan: Plan,
  notes: string,
): Promise<ExecutionResult> {
  const { transcript, code, tools } = await runToolTurns(request, chunks, plan, notes);
  const data = await chatJson(
    [
      { role: 'system', content: FORMATTER_PROMPT },
      {
        role: 'user',
        content: [
          `User request: ${request}`,
          `Document chunks:\n${formatChunks(chunks)}`,
          `Planner steps:\n${formatPlan(plan)}`,
          `Executor transcript:\n${transcript}`,
        ].join('\n\n'),
      },
    ],
    { temperature: 0.1 },
  );
  const value = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  return { ...parseResult({ ...value, code: code || value.code }), tools };
}

export async function forceFinalAnswer(
  request: string,
  chunks: RetrievedChunk[],
  trail: string,
): Promise<ExecutionResult> {
  const data = await chatJson(
    [
      { role: 'system', content: FORCE_PROMPT },
      {
        role: 'user',
        content: `User request: ${request}\n\nDocument chunks:\n${formatChunks(chunks)}\n\nWork so far:\n${trail}`,
      },
    ],
    { temperature: 0.1 },
  );
  // the round limit was reached, so even a model request for replanning is treated as final
  return { ...parseResult(data), status: 'done' };
}
