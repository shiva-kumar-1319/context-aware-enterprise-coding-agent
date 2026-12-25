import type { Plan } from '@/lib/agent/types';
import type { RetrievedChunk } from '@/lib/rag/retriever';

// shared context formatter so planner and executor see the same page-tagged source text
export function formatChunks(chunks: RetrievedChunk[]): string {
  if (!chunks.length) return 'No document chunks matched this request.';
  return chunks
    .map((chunk) => `[${chunk.documentName}, p. ${chunk.pageNumber}]\n${chunk.content}`)
    .join('\n\n');
}

export function formatPlan(plan: Plan): string {
  return plan.steps.map((step, index) => `${index + 1}. ${step.action}: ${step.detail}`).join('\n');
}
