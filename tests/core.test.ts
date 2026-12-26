import { test } from 'node:test';
import { createRouter } from '../lib/llm/client';
import { fetchWithRetry } from '../lib/http/retry';

test('long Gemini cooldowns do not trigger early retries', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () =>
    new Response(JSON.stringify({retryDelay:'55s'}), {status:429}));
  const {res} = await fetchWithRetry('https://example.invalid', {});
  assert.equal(res.status, 429);
  assert.equal(mock.mock.callCount(), 1);
});

test('429 fails over, observes Retry-After and recovers the primary', async () => {
  let time = 0;
  const route = createRouter(() => time);
  const calls: string[] = [];
  const send = async (model: string) => {
    calls.push(model);
    return { res: new Response(null, {status: calls.length === 1 ? 429 : 200, headers: {'Retry-After':'864'}}), detail: '' };
  };
  for (time of [0, 863999, 864000]) await route(['a','b'], send);
  assert.deepEqual(calls, ['a','b','b','a']);
});
test('exhausted models fail without duplicate calls or retry storms', async () => {
  const route = createRouter();
  let count = 0;
  const send = async () => {
    count++;
    return {res: new Response(null, {status: 429}), detail: ''};
  };
  for (let i = 0; i < 1000; i++) await assert.rejects(route(['a','a','b'], send), /429/);
  assert.equal(count, 2);
});
test('invalid credentials are not retried on another model', async () => {
  let count = 0;
  await createRouter()(['a','b'], async () => {
    count++;
    return {res: new Response(null, {status: 401}), detail: ''};
  });
  assert.equal(count, 1);
});
import { publicError } from '../lib/http/errors';
import { streamAnswer, NO_CONTEXT } from '../lib/rag/answer';
import { requireUser } from '../lib/http/auth';
import { readFile } from 'node:fs/promises';
import { extractPages } from '../lib/rag/pdf';
import { localLimit } from '../lib/http/rate-limit';
import assert from 'node:assert/strict';
import { mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { inWorkspace, runTool } from '../lib/mcp/tools';
import { chunkText } from '../lib/rag/chunker';
import { toSources } from '../lib/rag/retriever';
import { chatSchema, uploadSchema } from '../lib/http/schemas';

test('provider failures do not expose upstream response bodies', () => {
  const error = new Error('Groq stream failed (429): private prompt');
  assert.match(publicError(error, 'failed'), /request limit/);
  assert.equal(publicError(new Error('internal detail'), 'failed'), 'failed');
});

test('sample preserves distinct page evidence', async () => {
  const pages = await extractPages(await readFile('public/orion-release-policy.pdf'));
  assert.equal(pages.length, 2);
  assert.match(pages[0], /two approvals/);
  assert.match(pages[1], /15 minutes/);
});
test('no evidence returns a fixed refusal without generation', async () => {
  let answer = '';
  await streamAnswer('Unknown policy', [], value => { answer += value; });
  assert.equal(answer, NO_CONTEXT);
});
test('missing credential is rejected before database access', async () => {
  const response = await requireUser(new Request('https://example.test'));
  assert.ok(response instanceof Response);
  assert.equal(response.status, 401);
});

test('sliding limit blocks request 21 and releases expired slots', () => {
  for (let n = 0; n < 20; n++) assert.ok(localLimit('chat:a', n).success);
  assert.equal(localLimit('chat:a', 59999).success, false);
  assert.ok(localLimit('chat:b', 59999).success);
  assert.ok(localLimit('chat:a', 60000).success);
});

test('overlapping windows preserve the final word', () => {
  assert.deepEqual(chunkText('a b c d e', 3, 1), ['a b c', 'c d e']);
});
test('invalid overlap terminates immediately', () => assert.throws(() => chunkText('a', 2, 2)));
test('blank pages create no chunks', () => assert.deepEqual(chunkText('  '), []));
test('citations group by both document and page', () => {
  const c = { documentId: 'a', documentName: 'policy', id: '1', content: '', pageNumber: 1, distance: 0 };
  assert.equal(toSources([c, c, {...c, documentId: 'b'}, {...c, pageNumber: 2}]).length, 3);
});
test('reject blank and oversized questions', () => {
  for (const question of [' ', 'x'.repeat(2001)]) assert.equal(chatSchema.safeParse({question}).success, false);
});
test('reject empty PDF', () => {
  assert.equal(uploadSchema.safeParse({file: new File([], 'x.pdf', {type: 'application/pdf'})}).success, false);
});
test('tools fail closed without a workspace', async () => {
  assert.equal((await runTool('read_file', {path: 'x'})).ok, false);
});
test('concurrent owners cannot read, search or overwrite each other’s files', async t => {
  const base = await mkdtemp(path.join(tmpdir(), 'workspace-test-'));
  const old = process.env.AGENT_WORKSPACE;
  delete process.env.VERCEL;
  process.env.AGENT_WORKSPACE = base;
  t.after(async () => {
    if (old === undefined) delete process.env.AGENT_WORKSPACE;
    else process.env.AGENT_WORKSPACE = old;
    await rm(base, {recursive: true, force: true});
  });
  await Promise.all(['alice','bob'].map(owner => inWorkspace(owner, async () => {
    assert.ok((await runTool('write_code', {path:'x', code:owner})).ok);
  })));
  await inWorkspace('alice', async () => {
    assert.equal((await runTool('read_file', {path:'x'})).output, 'alice');
    assert.match((await runTool('search_codebase', {query:'bob'})).output, /^No matches/);
    await symlink(path.join(base,'users','bob'), path.join(base,'users','alice','link'), 'junction');
    for (const file of ['../bob/x','link/x',path.join(base,'users','bob','x')]) {
      assert.equal((await runTool('write_code', {path:file,code:'bad'})).ok, false);
      assert.equal((await runTool('read_file', {path:file})).ok, false);
    }
  });
  await inWorkspace('bob', async () => assert.equal((await runTool('read_file', {path:'x'})).output, 'bob'));
});
