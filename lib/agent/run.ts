import { executePlan, forceFinalAnswer } from '@/lib/agent/executor';
import { planRequest } from '@/lib/agent/planner';
import type { AgentIteration, ExecutionResult } from '@/lib/agent/types';
import type { RetrievedChunk } from '@/lib/rag/retriever';

const MAX_ITERATIONS = 3;

export type AgentRun = { final: ExecutionResult; iterations: AgentIteration[] };

import { inWorkspace } from '@/lib/mcp/tools';

export function runAgent(request: string, chunks: RetrievedChunk[], owner: string): Promise<AgentRun> {
  return inWorkspace(owner, () => executeRounds(request, chunks));
}

async function executeRounds(request: string, chunks: RetrievedChunk[]): Promise<AgentRun> {
  const iterations: AgentIteration[] = [];
  let notes = '';
  let final: ExecutionResult | null = null;

  for (let round = 1; round <= MAX_ITERATIONS; round++) {
    const plan = await planRequest(request, chunks, notes);
    const result = await executePlan(request, chunks, plan, notes);
    iterations.push({
      iteration: round,
      steps: plan.steps,
      status: result.status,
      notes: result.notes,
      tools: result.tools,
    });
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
    final = await forceFinalAnswer(request, chunks, trail);
    iterations.push({
      iteration: MAX_ITERATIONS + 1,
      steps: [],
      status: 'forced',
      notes: 'Iteration limit reached; final answer forced.',
      tools: [],
    });
  }

  return { final, iterations };
}
