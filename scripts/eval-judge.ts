import { chatJson } from '@/lib/llm/client';
import { NO_CONTEXT } from '@/lib/rag/answer';
import type { RetrievedChunk } from '@/lib/rag/retriever';

const JUDGE_PROMPT = [
  'You are a strict groundedness judge for a document question answering system.',
  'Decide whether every factual claim in the answer is supported by the provided sources.',
  'An answer that only says it could not find information in the documents is grounded.',
  'Reply with strict json only in this exact shape: {"grounded": true} or {"grounded": false}',
].join(' ');

function sourcesText(chunks: RetrievedChunk[]): string {
  if (!chunks.length) return '(no sources retrieved)';
  return chunks
    .map((chunk) => `[${chunk.documentName}, p. ${chunk.pageNumber}]\n${chunk.content}`)
    .join('\n\n')
    .slice(0, 7000);
}

export async function judgeGrounded(
  question: string,
  answer: string,
  chunks: RetrievedChunk[],
): Promise<boolean> {
  // the fixed no-context reply makes no factual claims, so it is grounded by definition
  if (answer.trim() === NO_CONTEXT) return true;
  const data = await chatJson(
    [
      { role: 'system', content: JUDGE_PROMPT },
      {
        role: 'user',
        content: `Question: ${question}\n\nSources:\n${sourcesText(chunks)}\n\nAnswer:\n${answer}`,
      },
    ],
    { temperature: 0 },
  );
  return (data as { grounded?: unknown } | null)?.grounded === true;
}
