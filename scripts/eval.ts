import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { measureIndexing } from './eval-index';
import { QUESTIONS } from './eval-questions';
import { DOCS, evaluateQuestion, seed, type Detail } from './eval-run';
import { createEvalStore } from './eval-store';
import { buildResults } from './eval-summary';
import { throttleGroq } from './eval-throttle';

async function main(): Promise<void> {
  throttleGroq();
  const workspace = path.join(process.cwd(), '.agent-workspace', 'eval');
  await rm(workspace, { recursive: true, force: true });
  await mkdir(workspace, { recursive: true });
  process.env.AGENT_WORKSPACE = workspace;

  try {
    const { client } = createEvalStore();
    await seed(client);
    const details: Detail[] = [];
    for (let index = 0; index < QUESTIONS.length; index++) {
      const detail = await evaluateQuestion(client, QUESTIONS[index]);
      details.push(detail);
      const okTools = detail.tools.filter((tool) => tool.ok).length;
      console.log(
        `[${index + 1}/${QUESTIONS.length}] ${Math.round(detail.latencyMs)}ms grounded=${detail.grounded} rounds=${detail.rounds} tools=${okTools}/${detail.tools.length}`,
      );
    }

    const indexing = await measureIndexing(createEvalStore().client);
    const results = buildResults(details, QUESTIONS, indexing, DOCS.length);
    const out = path.join(process.cwd(), 'eval', 'results.json');
    await mkdir(path.dirname(out), { recursive: true });
    await writeFile(out, `${JSON.stringify(results, null, 2)}\n`, 'utf8');
    const { details: _details, ...summary } = results;
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
