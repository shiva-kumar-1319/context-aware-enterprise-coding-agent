import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { inWorkspace, runTool } from '../lib/mcp/tools';

async function main() {
  const root = await mkdtemp(path.join(tmpdir(), 'agent-load-'));
  delete process.env.VERCEL;
  process.env.AGENT_WORKSPACE = root;
  const owners = 100;
  const rounds = 5;
  const times: number[] = [];
  const start = performance.now();
  try {
    const jobs = Array.from({length: owners}, (_, id) => inWorkspace('user-' + id, async () => {
      for (let r = 0; r < rounds; r++) {
        const code = 'marker-' + id + '-' + r;
        const path = 'shared-name.txt';
        const t = performance.now();
        assert.ok((await runTool('write_code', {path, code})).ok);
        assert.equal((await runTool('read_file', {path})).output, code);
        assert.equal((await runTool('read_file', {path: '../user-' + ((id+1)%owners) + '/' + path})).ok, false);
        times.push(performance.now()-t);
      }
    }));
    const results = await Promise.allSettled(jobs);
    for (const result of results) if (result.status === 'rejected') throw result.reason;
    times.sort((a,b) => a-b);
    const report = {date: new Date().toISOString(), platform: process.platform, node: process.version,
      owners, rounds, operations: times.length * 3, verifiedReadbacks: times.length,
      crossOwnerDenials: times.length, totalMs: Math.round(performance.now()-start),
      p95RoundMs: Math.round(times[Math.ceil(times.length * 0.95)-1])};
    console.log(report);
    await writeFile('eval/workspace.json', JSON.stringify(report, null, 2) + '\n');
  } finally {
    await rm(root, {recursive:true, force:true});
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
