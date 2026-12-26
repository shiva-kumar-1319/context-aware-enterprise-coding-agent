import { formatChunks, formatPlan } from '@/lib/agent/context';
import type { ExecutionResult, Plan } from '@/lib/agent/types';
import type { RetrievedChunk } from '@/lib/rag/retriever';

export function userBrief(request: string, chunks: RetrievedChunk[], plan: Plan, notes: string): string {
  return [
    `User request: ${request}`,
    `Document chunks:\n${formatChunks(chunks)}`,
    `Planner steps:\n${formatPlan(plan)}`,
    notes ? `Notes from previous rounds:\n${notes}` : '',
  ].filter(Boolean).join('\n\n');
}

export function parseArgs(raw: string): Record<string, unknown> {
  try {
    const value = JSON.parse(raw || '{}');
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    // malformed arguments become an empty call, so the tool reports a failure and the loop continues
    return {};
  }
}

export function stripFences(code: string): string {
  const match = /^```[\w-]*\n([\s\S]*?)\n```$/.exec(code.trim());
  return match ? match[1] : code.trim();
}

export function parseResult(data: unknown): ExecutionResult {
  const value = (data ?? {}) as Record<string, unknown>;
  const code = typeof value.code === 'string' ? stripFences(value.code) : '';
  const rawAnswer = typeof value.answer === 'string' && value.answer.trim() ? value.answer.trim() : 'No answer produced.';
  // models sometimes repeat the code block in prose, so drop fences when a code field is present
  const plain = code ? rawAnswer.replace(/```[\s\S]*?```/g, '').trim() || 'Generated code is shown below.' : rawAnswer;
  // gpt-oss still uses bold markers in prose despite the plain-text prompt; the bubble renders plain text
  const answer = plain.replace(/\*\*(.+?)\*\*/g, '$1');
  return {
    status: value.status === 'needs_replan' ? 'needs_replan' : 'done',
    answer,
    code,
    notes: typeof value.notes === 'string' ? value.notes.trim() : '',
    tools: [],
  };
}
