import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export type ToolResult = { ok: boolean; output: string };

export type McpTool = {
  name: 'read_file' | 'search_codebase' | 'write_code';
  description: string;
  inputSchema: Record<string, unknown>;
  run: (input: Record<string, unknown>) => Promise<ToolResult>;
};

// file tools stay inside a dedicated folder so a model-chosen path can never reach app code or secrets
const WORKSPACE = path.resolve(process.env.AGENT_WORKSPACE ?? '.agent-workspace');
const MAX_READ = 12000;

function workspacePath(input: unknown): string | null {
  if (typeof input !== 'string' || !input.trim()) return null;
  const full = path.resolve(WORKSPACE, input.trim());
  if (full !== WORKSPACE && !full.startsWith(WORKSPACE + path.sep)) return null;
  return full;
}

function fail(message: string): ToolResult {
  return { ok: false, output: message };
}

async function readFileTool(input: Record<string, unknown>): Promise<ToolResult> {
  const full = workspacePath(input.path);
  if (!full) return fail('path must be relative and stay inside the agent workspace');
  const text = await readFile(full, 'utf8');
  return { ok: true, output: text.slice(0, MAX_READ) };
}

// stub for day 2: there is no code index yet, so return a note the executor can record and move past
async function searchCodebaseTool(input: Record<string, unknown>): Promise<ToolResult> {
  const query = String(input.query ?? '').trim();
  if (!query) return fail('query is required');
  return { ok: true, output: `search_codebase is a stub until a code index exists; skipped "${query}".` };
}

async function writeCodeTool(input: Record<string, unknown>): Promise<ToolResult> {
  const full = workspacePath(input.path);
  if (!full) return fail('path must be relative and stay inside the agent workspace');
  if (typeof input.code !== 'string' || !input.code.trim()) return fail('code is required');
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, input.code, 'utf8');
  const relative = path.relative(WORKSPACE, full).replace(/\\/g, '/');
  const lines = input.code.trimEnd().split('\n').length;
  return { ok: true, output: `Wrote ${relative} (${lines} lines)` };
}

export const tools: McpTool[] = [
  {
    name: 'read_file',
    description: 'Read a text file from the agent workspace.',
    inputSchema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
    run: readFileTool,
  },
  {
    name: 'search_codebase',
    description: 'Search the codebase for a query (stub until a code index exists).',
    inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
    run: searchCodebaseTool,
  },
  {
    name: 'write_code',
    description: 'Save generated code to a relative path in the agent workspace.',
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'string' }, code: { type: 'string' } },
      required: ['path', 'code'],
    },
    run: writeCodeTool,
  },
];

export async function callTool(name: string, args: unknown): Promise<ToolResult> {
  const tool = tools.find((candidate) => candidate.name === name);
  if (!tool) return fail(`Unknown tool: ${name}`);
  const input = args && typeof args === 'object' ? (args as Record<string, unknown>) : {};
  try {
    return await tool.run(input);
  } catch (error) {
    // tool errors become ok:false data for the executor, never exceptions that end the request
    return fail(error instanceof Error ? error.message : 'Tool failed.');
  }
}
