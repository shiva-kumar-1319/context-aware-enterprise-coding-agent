import type { EvalQuestion } from './eval-questions';

export function percentile(values: number[], rank: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.max(0, Math.ceil((rank / 100) * sorted.length) - 1);
  return Math.round(sorted[index]);
}

// precision@5 counts only top-5 chunks from the expected document and ground-truth pages; missing slots score zero
export function precisionAt5(chunks: { documentName: string; pageNumber: number }[], question: EvalQuestion): number {
  const relevant = chunks
    .slice(0, 5)
    .filter((chunk) => chunk.documentName === question.document && question.pages.includes(chunk.pageNumber)).length;
  return relevant / 5;
}

export function citedPages(answer: string): number[] {
  return [...answer.matchAll(/\[p\.\s*(\d+)\]/g)].map((match) => Number(match[1]));
}

export function citationAccuracy(answers: { answer: string; question: EvalQuestion }[]): {
  citations: number;
  accurate: number;
  percent: number;
} {
  let citations = 0;
  let accurate = 0;
  for (const { answer, question } of answers) {
    for (const page of citedPages(answer)) {
      citations++;
      if (question.pages.includes(page)) accurate++;
    }
  }
  return { citations, accurate, percent: citations ? (accurate / citations) * 100 : 0 };
}
