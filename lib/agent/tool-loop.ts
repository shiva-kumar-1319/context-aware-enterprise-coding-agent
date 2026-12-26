import { EXECUTOR_PROMPT } from '@/lib/agent/prompts';
import { parseArgs, stripFences, userBrief } from '@/lib/agent/result';
import type { Plan, ToolOutcome } from '@/lib/agent/types';
import { chat } from '@/lib/llm/client';
import type { LlmMessage } from '@/lib/llm/types';
import { callMcpTool, openMcp, toLlmTools } from '@/lib/mcp/client';
import type { RetrievedChunk } from '@/lib/rag/retriever';

const MAX_TOOL_TURNS = 4;

export type ToolRun = { transcript: string; code: string; tools: ToolOutcome[] };

export async function runToolTurns(
  request: string,
  chunks: RetrievedChunk[],
  plan: Plan,
  notes: string,
): Promise<ToolRun> {
  const session = await openMcp();
  try {
    const llmTools = await toLlmTools(session.client);
    const messages: LlmMessage[] = [
      { role: 'system', content: EXECUTOR_PROMPT },
      { role: 'user', content: userBrief(request, chunks, plan, notes) },
    ];
    const log: string[] = [];
    const tools: ToolOutcome[] = [];
    let savedCode = '';

    for (let turn = 0; turn < MAX_TOOL_TURNS; turn++) {
      const { content, toolCalls } = await chat(messages, { tools: llmTools, temperature: 0.2 });
      if (!toolCalls.length) {
        log.push(content || 'Executor finished without a message.');
        return { transcript: log.join('\n\n'), code: savedCode, tools };
      }
      messages.push({ role: 'assistant', content: content || null, tool_calls: toolCalls });
      for (const call of toolCalls) {
        const args = parseArgs(call.function.arguments);
        if (call.function.name === 'write_code' && typeof args.code === 'string' && args.code.trim()) {
          // remember the latest code sent to write_code so the returned block matches the saved file
          savedCode = stripFences(args.code);
        }
        const result = await callMcpTool(session.client, call.function.name, args);
        tools.push({ name: call.function.name, ok: result.ok });
        // keep the log short so large files or generated code do not bloat the formatter prompt
        log.push(`${call.function.name}: ${result.ok ? 'ok' : 'failed'} - ${result.output}`.slice(0, 1000));
        messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) });
      }
    }

    log.push('Tool turn limit reached; continue with the information already gathered.');
    return { transcript: log.join('\n\n'), code: savedCode, tools };
  } finally {
    await session.close();
  }
}
