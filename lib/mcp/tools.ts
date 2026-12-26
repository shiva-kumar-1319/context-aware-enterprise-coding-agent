import { mkdir, readdir, readFile, stat, writeFile, lstat } from 'node:fs/promises';
import { AsyncLocalStorage } from 'node:async_hooks';
import { tmpdir } from 'node:os';
import path from 'node:path';

export type ToolResult = { ok: boolean; output: string };
type ToolName = 'read_file' | 'search_codebase' | 'write_code';
type ToolInput = Record<string, unknown>;

const MAX_READ = 12000;
const MAX_SEARCH_RESULTS = 40;
const MAX_SEARCH_FILE = 120_000;

const scope = new AsyncLocalStorage<string>();
function root() {
  const dir = scope.getStore();
  if (!dir) throw new Error('Missing workspace');
  return dir;
}

export async function inWorkspace<T>(owner: string, task: () => Promise<T>) {
  if (!/^[a-z0-9-]{1,64}$/i.test(owner)) throw new Error('Invalid owner');
  const base = process.env.VERCEL ? path.join(tmpdir(), 'agent') : process.env.AGENT_WORKSPACE ?? '.agent-workspace';
  const dir = path.resolve(base, 'users', owner);
  await mkdir(dir, { recursive: true });
  if ((await lstat(dir)).isSymbolicLink()) throw new Error('Invalid workspace');
  return scope.run(dir, task);
}

async function safePath(input: unknown): Promise<string | null> {
  const workspace = root();
  if (typeof input !== 'string' || !input.trim()) return null;
  if (path.isAbsolute(input) || input.includes(':')) return null;
  const full = path.resolve(workspace, input.trim());
  // model-chosen paths stay inside the workspace so traversal cannot read or overwrite app files
  if (!full.startsWith(workspace + path.sep)) return null;
  for (let current = full; current !== workspace; current = path.dirname(current)) {
    const info = await lstat(current).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (info?.isSymbolicLink()) return null;
  }
  return full;
}

async function readFileTool(input: ToolInput): Promise<ToolResult> {
  const full = await safePath(input.path);
  if (!full) return { ok: false, output: 'path must be relative and stay inside the agent workspace' };
  const text = await readFile(full, 'utf8');
  return { ok: true, output: text.slice(0, MAX_READ) };
}

async function grep(dir: string, needle: string, matches: string[]): Promise<void> {
  if (matches.length >= MAX_SEARCH_RESULTS) return;
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (matches.length >= MAX_SEARCH_RESULTS) return;
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.isSymbolicLink()) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await grep(full, needle, matches);
      continue;
    }
    if (!entry.isFile() || (await stat(full)).size > MAX_SEARCH_FILE) continue;
    const text = await readFile(full, 'utf8');
    if (text.includes('\0')) continue;
    const relative = path.relative(root(), full).replace(/\\/g, '/');
    text.split('\n').forEach((line, index) => {
      if (matches.length < MAX_SEARCH_RESULTS && line.toLowerCase().includes(needle)) {
        matches.push(`${relative}:${index + 1}: ${line.trim().slice(0, 160)}`);
      }
    });
  }
}

async function searchCodebaseTool(input: ToolInput): Promise<ToolResult> {
  const query = typeof input.query === 'string' ? input.query.trim() : '';
  if (!query) return { ok: false, output: 'query is required' };
  const matches: string[] = [];
  await grep(root(), query.toLowerCase(), matches);
  return { ok: true, output: matches.length ? matches.join('\n').slice(0, MAX_READ) : `No matches for "${query}".` };
}

async function writeCodeTool(input: ToolInput): Promise<ToolResult> {
  const full = await safePath(input.path);
  if (!full) return { ok: false, output: 'path must be relative and stay inside the agent workspace' };
  if (typeof input.code !== 'string' || !input.code.trim()) return { ok: false, output: 'code is required' };
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, input.code, 'utf8');
  const relative = path.relative(root(), full).replace(/\\/g, '/');
  const lines = input.code.trimEnd().split('\n').length;
  return { ok: true, output: `Wrote ${relative} (${lines} lines)` };
}

const tools: { name: ToolName; run: (input: ToolInput) => Promise<ToolResult> }[] = [
  { name: 'read_file', run: readFileTool },
  { name: 'search_codebase', run: searchCodebaseTool },
  { name: 'write_code', run: writeCodeTool },
];

export async function runTool(name: string, input: ToolInput): Promise<ToolResult> {
  const tool = tools.find((candidate) => candidate.name === name);
  if (!tool) return { ok: false, output: `Unknown tool: ${name}` };
  try {
    return await tool.run(input);
  } catch (error) {
    // tool failures return ok:false data so the executor loop can record them and keep going
    return { ok: false, output: 'Workspace operation failed.' };
  }
}
