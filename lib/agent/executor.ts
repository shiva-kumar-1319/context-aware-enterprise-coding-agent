import { formatChunks, formatPlan } from '@/lib/agent/context';
import { EXECUTOR_PROMPT, FORCE_PROMPT, FORMATTER_PROMPT } from '@/lib/agent/prompts';
import { parseArgs, parseResult, stripFences, userBrief } from '@/lib/agent/result';
import type { ExecutionResult, Plan } from '@/lib/agent/types';
import { chat, chatJson, type LlmMessage, type LlmTool } from '@/lib/llm/client';
import { callTool, tools } from '@/lib/mcp/tools';
import type { RetrievedChunk } from '@/lib/rag/retriever';

const MAX_TOOL_TURNS = 4;

const llmTools: LlmTool[] = tools.map((tool) => ({
  type: 'function',
  function: { name: tool.name, description: tool.description, parameters: tool.inputSchema },
}));

type ToolRun = { transcript: string; code: string };

async function runToolTurns(request: string, chunks: RetrievedChunk[], plan: Plan, notes: string): Promise<ToolRun> {
  const messages: LlmMessage[] = [
    { role: 'system', content: EXECUTOR_PROMPT },
    { role: 'user', content: userBrief(request, chunks, plan, notes) },
  ];
  const log: string[] = [];
  let savedCode = '';

  for (let turn = 0; turn < MAX_TOOL_TURNS; turn++) {
    const { content, toolCalls } = await chat(messages, { tools: llmTools, temperature: 0.2 });
    if (!toolCalls.length) {
      log.push(content || 'Executor finished without a message.');
      return { transcript: log.join('\n\n'), code: savedCode };
    }
    messages.push({ role: 'assistant', content: content || null, tool_calls: toolCalls });
    for (const call of toolCalls) {
      const args = parseArgs(call.function.arguments);
      if (call.function.name === 'write_code' && typeof args.code === 'string' && args.code.trim()) {
        // remember the latest code sent to write_code so the returned block matches the saved file
        savedCode = stripFences(args.code);
      }
      const result = await callTool(call.function.name, args);
      // keep the log short so large files or generated code do not bloat the formatter prompt
      log.push(`${call.function.name}: ${result.ok ? 'ok' : 'failed'} - ${result.output}`.slice(0, 1000));
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) });
    }
  }

  log.push('Tool turn limit reached; continue with the information already gathered.');
  return { transcript: log.join('\n\n'), code: savedCode };
}

export async function executePlan(
  request: string,
  chunks: RetrievedChunk[],
  plan: Plan,
  notes: string,
): Promise<ExecutionResult> {
  const { transcript, code } = await runToolTurns(request, chunks, plan, notes);
  const data = await chatJson(
    [
      { role: 'system', content: FORMATTER_PROMPT },
      {
        role: 'user',
        content: [
          `User request: ${request}`,
          `Document chunks:\n${formatChunks(chunks)}`,
          `Planner steps:\n${formatPlan(plan)}`,
          `Executor transcript:\n${transcript}`,
        ].join('\n\n'),
      },
    ],
    { temperature: 0.1 },
  );
  const value = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  return parseResult({ ...value, code: code || value.code });
}

export async function forceFinalAnswer(
  request: string,
  chunks: RetrievedChunk[],
  trail: string,
): Promise<ExecutionResult> {
  const data = await chatJson(
    [
      { role: 'system', content: FORCE_PROMPT },
      {
        role: 'user',
        content: `User request: ${request}\n\nDocument chunks:\n${formatChunks(chunks)}\n\nWork so far:\n${trail}`,
      },
    ],
    { temperature: 0.1 },
  );
  // the round limit was reached, so even a model request for replanning is treated as final
  return { ...parseResult(data), status: 'done' };
}
