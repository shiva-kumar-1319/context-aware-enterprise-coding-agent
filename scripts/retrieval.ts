import { writeFile } from 'node:fs/promises';
import { retrieveChunks } from '../lib/rag/retriever';
import { createEvalStore } from './eval-store';
import { seed } from './eval-run';
import { QUESTIONS } from './eval-questions';

async function main() {
  const { client } = createEvalStore();
  await seed(client);
  const ranks: (number | null)[] = [];
  for (const item of QUESTIONS) {
    const chunks = await retrieveChunks(item.question, client);
    const index = chunks.findIndex(c => c.documentName === item.document && item.pages.includes(c.pageNumber));
    ranks.push(index < 0 ? null : index + 1);
  }
  const results = {
    date: new Date().toISOString(), questions: ranks.length,
    top1: ranks.filter(rank => rank === 1).length,
    top5: ranks.filter(rank => rank !== null).length, ranks,
  };
  console.log(results);
  await writeFile('eval/retrieval.json', JSON.stringify(results, null, 2) + '\n');
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
