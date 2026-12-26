import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { LlmTool } from '@/lib/llm/types';
import { createMcpServer } from '@/lib/mcp/server';
import type { ToolResult } from '@/lib/mcp/tools';

export type McpSession = { client: Client; close: () => Promise<void> };

export async function openMcp(): Promise<McpSession> {
  const server = createMcpServer();
  const client = new Client({ name: 'coding-agent-client', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

export async function toLlmTools(client: Client): Promise<LlmTool[]> {
  const { tools } = await client.listTools();
  return tools.map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description ?? '',
      parameters: tool.inputSchema as unknown as Record<string, unknown>,
    },
  }));
}

export async function callMcpTool(
  client: Client,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolResult> {
  try {
    const result = await client.callTool({ name, arguments: args });
    const content = Array.isArray(result.content) ? (result.content as { type?: unknown; text?: unknown }[]) : [];
    const output = content
      .map((item) => (item.type === 'text' && typeof item.text === 'string' ? item.text : ''))
      .filter(Boolean)
      .join('\n');
    // mcp reports tool failures as isError, so map it to ok:false instead of throwing inside the loop
    return { ok: !result.isError, output: output || 'Tool failed.' };
  } catch (error) {
    return { ok: false, output: error instanceof Error ? error.message : 'Tool call failed.' };
  }
}
