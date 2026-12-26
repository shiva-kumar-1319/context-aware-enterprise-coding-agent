import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { runTool, type ToolResult } from '@/lib/mcp/tools';

function toContent(result: ToolResult) {
  return { content: [{ type: 'text' as const, text: result.output }], isError: !result.ok };
}

export function createMcpServer(): McpServer {
  const server = new McpServer({ name: 'coding-agent-tools', version: '1.0.0' });

  server.registerTool(
    'read_file',
    { description: 'Read a text file from the agent workspace.', inputSchema: { path: z.string() } },
    async ({ path }) => toContent(await runTool('read_file', { path })),
  );

  server.registerTool(
    'search_codebase',
    { description: 'Recursively search workspace files for text.', inputSchema: { query: z.string() } },
    async ({ query }) => toContent(await runTool('search_codebase', { query })),
  );

  server.registerTool(
    'write_code',
    {
      description: 'Save generated code to a relative path in the agent workspace.',
      inputSchema: { path: z.string(), code: z.string() },
    },
    async ({ path, code }) => toContent(await runTool('write_code', { path, code })),
  );

  return server;
}
