import { citationAccuracy, percentile } from './eval-metrics';
import type { EvalQuestion } from './eval-questions';
import type { Detail } from './eval-run';

export type Indexing = { pages: number; chunks: number; seconds: number; chunksPerSecond: number };

const avg = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
const round = (value: number, digits = 1) => Number(value.toFixed(digits));

export function buildResults(details: Detail[], questions: EvalQuestion[], indexing: Indexing, documents: number) {
  const toolCalls = details.flatMap((detail) => detail.tools);
  const citations = citationAccuracy(details.map((detail, index) => ({ answer: detail.answer, question: questions[index] })));
  const latencies = details.map((detail) => detail.latencyMs);
  return {
    generatedAt: new Date().toISOString(),
    models: {
      chat: process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-120b',
      embedding: process.env.GEMINI_EMBED_MODEL?.trim() || 'gemini-embedding-2',
    },
    corpus: { documents, questions: questions.length },
    retrieval: {
      precisionAt5: round(avg(details.map((detail) => detail.precisionAt5)), 2),
      groundednessPct: round((details.filter((detail) => detail.grounded).length / details.length) * 100),
      citationAccuracyPct: round(citations.percent),
      citations: citations.citations,
      accurateCitations: citations.accurate,
    },
    chatLatency: { p50Ms: percentile(latencies, 50), p95Ms: percentile(latencies, 95) },
    agent: {
      avgIterations: round(avg(details.map((detail) => detail.rounds)), 2),
      threeRoundCompletionPct: round((details.filter((detail) => !detail.forced).length / details.length) * 100),
      toolSuccessPct: toolCalls.length ? round((toolCalls.filter((tool) => tool.ok).length / toolCalls.length) * 100) : null,
      toolCalls: toolCalls.length,
    },
    indexing: {
      pages: indexing.pages,
      chunks: indexing.chunks,
      seconds: round(indexing.seconds, 2),
      chunksPerSecond: round(indexing.chunksPerSecond, 1),
    },
    notes:
      'Real Groq chat and Gemini embedding APIs against an in-memory cosine index of the two sample PDFs; the 30-page indexing run uses the same ingest pipeline on a generated PDF.',
    details,
  };
}
