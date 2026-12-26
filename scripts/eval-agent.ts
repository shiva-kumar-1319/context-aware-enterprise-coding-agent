import type { SupabaseClient } from '@supabase/supabase-js';
import { runAgent } from '@/lib/agent/run';
import { retrieveChunks } from '@/lib/rag/retriever';

export type ToolOutcome = { name: string; ok: boolean };
export type AgentDetail = { rounds: number; forced: boolean; tools: ToolOutcome[] };

export async function evaluateAgent(
  client: SupabaseClient,
  question: string,
  chunks: Awaited<ReturnType<typeof retrieveChunks>>,
): Promise<AgentDetail> {
  const { iterations } = await runAgent(question, chunks, 'eval-user');
  return {
    // the forced finalization entry is not a planner-executor round
    rounds: iterations.filter((item) => item.status !== 'forced').length,
    forced: iterations.some((item) => item.status === 'forced'),
    tools: iterations.flatMap((item) => item.tools),
  };
}
