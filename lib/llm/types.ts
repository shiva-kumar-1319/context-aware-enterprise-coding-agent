export type ToolCall = {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
};

export type LlmMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; content: string; tool_call_id: string };

export type LlmTool = {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
};

export type ChatOptions = {
  temperature?: number;
  json?: boolean;
  tools?: LlmTool[];
  toolChoice?: 'auto' | 'none';
  maxTokens?: number;
};

export type ChatResult = { content: string; toolCalls: ToolCall[] };
