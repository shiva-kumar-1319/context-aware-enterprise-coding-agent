import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { streamAnswer } from '@/lib/rag/answer';
import { ingestPdf } from '@/lib/rag/ingest';
import { retrieveChunks } from '@/lib/rag/retriever';
import { evaluateAgent } from './eval-agent';
import { judgeGrounded } from './eval-judge';
import { precisionAt5 } from './eval-metrics';
import type { EvalQuestion } from './eval-questions';

export const DOCS = ['sample-company-policy.pdf', 'sample-engineering-runbook.pdf'];

export type Detail = {
  question: string;
  answer: string;
  precisionAt5: number;
  grounded: boolean;
  latencyMs: number;
  rounds: number;
  forced: boolean;
  tools: { name: string; ok: boolean }[];
};

export async function seed(client: SupabaseClient): Promise<void> {
  for (const name of DOCS) {
    const bytes = await readFile(path.join(process.cwd(), 'docs', name));
    const doc = await ingestPdf(new File([bytes], name, { type: 'application/pdf' }), client, 'eval-user');
    console.log(`indexed ${name}: ${doc.pages} pages, ${doc.chunks} chunks`);
  }
}

export async function evaluateQuestion(client: SupabaseClient, question: EvalQuestion): Promise<Detail> {
  const start = performance.now();
  const chunks = await retrieveChunks(question.question, client);
  let answer = '';
  await streamAnswer(question.question, chunks, (token) => {
    answer += token;
  });
  const latencyMs = performance.now() - start;
  const grounded = await judgeGrounded(question.question, answer, chunks);
  const agent = await evaluateAgent(client, question.question, chunks);
  return {
    question: question.question,
    answer,
    precisionAt5: precisionAt5(chunks, question),
    grounded,
    latencyMs,
    ...agent,
  };
}
