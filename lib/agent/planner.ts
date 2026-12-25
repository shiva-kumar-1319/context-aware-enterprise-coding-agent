import { formatChunks } from '@/lib/agent/context';
import { PLANNER_PROMPT } from '@/lib/agent/prompts';
import type { Plan, PlanAction, PlanStep } from '@/lib/agent/types';
import { chatJson } from '@/lib/llm/client';
import type { RetrievedChunk } from '@/lib/rag/retriever';

const ACTIONS: PlanAction[] = ['explain', 'write_code', 'search_docs'];
const MAX_STEPS = 5;

function parseStep(item: unknown): PlanStep {
  const value = (item ?? {}) as { action?: unknown; detail?: unknown };
  if (!ACTIONS.includes(value.action as PlanAction)) {
    throw new Error('Step action must be explain, write_code or search_docs.');
  }
  if (typeof value.detail !== 'string' || !value.detail.trim()) throw new Error('Step detail is required.');
  return { action: value.action as PlanAction, detail: value.detail.trim().slice(0, 600) };
}

export function parsePlan(data: unknown): Plan {
  const steps = (data as { steps?: unknown } | null)?.steps;
  if (!Array.isArray(steps) || !steps.length) throw new Error('Plan must contain at least one step.');
  return { steps: steps.slice(0, MAX_STEPS).map(parseStep) };
}

export async function planRequest(request: string, chunks: RetrievedChunk[], notes: string): Promise<Plan> {
  const data = await chatJson(
    [
      { role: 'system', content: PLANNER_PROMPT },
      {
        role: 'user',
        content: [
          `User request: ${request}`,
          `Document chunks:\n${formatChunks(chunks)}`,
          notes ? `Notes from previous rounds:\n${notes}` : '',
        ].filter(Boolean).join('\n\n'),
      },
    ],
    { temperature: 0.1 },
  );

  try {
    return parsePlan(data);
  } catch {
    // a malformed plan should not sink the request, so fall back to one grounded explain step
    return { steps: [{ action: 'explain', detail: request.slice(0, 500) }] };
  }
}
