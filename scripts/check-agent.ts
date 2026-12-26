import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { runAgent } from '../lib/agent/run';
import { inWorkspace, runTool } from '../lib/mcp/tools';
import { streamAnswer } from '../lib/rag/answer';

async function main() {
  const owner = randomUUID();
  const chunks = [{ id: 'demo', documentId: 'orion', documentName: 'Orion.pdf',
    pageNumber: 2, distance: 0, content: 'Roll back an Orion release if the error rate exceeds 2 percent.' }];
  const calls: {model: string; status: number}[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const response = await original(url, init);
    if (String(url).startsWith('https://api.groq.com/')) {
      calls.push({model: JSON.parse(String(init?.body)).model, status: response.status});
    }
    return response;
  };
  const start = performance.now();
  let answer = '';
  await streamAnswer('When should an Orion release be rolled back?', chunks, t => { answer += t; });
  assert.match(answer, /2\s*(%|percent)/i);
  console.log(answer);
  const streamedCitation = /\[p\.\s*2\]/.test(answer);
  const streamed = performance.now();
  const result = await runAgent('Write rollback.ts exporting function shouldRollback(errorPercent: number): boolean using the Orion policy. Use a simple numeric comparison. Read it back and cite the page.', chunks, owner);
  const tools = result.iterations.flatMap(i => i.tools);
  const file = await inWorkspace(owner, () => runTool('read_file', {path:'rollback.ts'}));
  assert.ok(file.ok);
  assert.match(file.output, /errorPercent\s*>\s*2\b/);
  assert.match(file.output, /shouldRollback/);
  const report = {date: new Date().toISOString(), calls, tools, streamedCitation,
    savedComparison: true, chatMs: Math.round(streamed-start), agentMs: Math.round(performance.now()-streamed)};
  console.log(report);
  await writeFile('eval/agent-check.json', JSON.stringify(report, null, 2) + '\n');
}
main().catch(error => { console.error(error.message.slice(0,140)); process.exitCode = 1; });
