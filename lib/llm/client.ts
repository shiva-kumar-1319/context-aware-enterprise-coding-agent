import { fetchWithRetry } from '@/lib/http/retry';
import type { ChatOptions, ChatResult, LlmMessage, ToolCall } from '@/lib/llm/types';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_MODEL = 'openai/gpt-oss-120b';

type MessageReply = { content?: string | null; tool_calls?: ToolCall[] };
type ApiResponse = { choices?: { message?: MessageReply }[] };
type StreamChunk = { choices?: { delta?: { content?: string } }[] };

function requestBody(messages: LlmMessage[], options: ChatOptions, stream = false): string {
  return JSON.stringify({
    model: process.env.GROQ_MODEL?.trim() || DEFAULT_MODEL,
    temperature: options.temperature ?? 0.2,
    max_tokens: options.maxTokens,
    messages,
    ...(options.json ? { response_format: { type: 'json_object' } } : {}),
    ...(options.tools ? { tools: options.tools, tool_choice: options.toolChoice ?? 'auto' } : {}),
    ...(stream ? { stream: true } : {}),
  });
}

async function post(messages: LlmMessage[], options: ChatOptions, stream = false) {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error('GROQ_API_KEY is missing; add it to .env.local');
  return fetchWithRetry(GROQ_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: requestBody(messages, options, stream),
  });
}

function clean(text: string): string {
  // gpt-oss pads numbers with narrow no-break spaces, which break page tags and json, so normalise them
  return text.replace(/[\u00a0\u202f]/g, ' ');
}

export async function chat(messages: LlmMessage[], options: ChatOptions = {}): Promise<ChatResult> {
  const { res, detail } = await post(messages, options);
  if (!res.ok) throw new Error(`Groq chat failed (${res.status}): ${detail}`);
  const data = (await res.json()) as ApiResponse;
  const message = data.choices?.[0]?.message;
  return { content: clean(message?.content ?? '').trim(), toolCalls: message?.tool_calls ?? [] };
}

export async function streamChat(
  messages: LlmMessage[],
  onToken: (token: string) => void,
  options: ChatOptions = {},
): Promise<string> {
  const { res, detail } = await post(messages, options, true);
  if (!res.ok || !res.body) throw new Error(`Groq stream failed (${res.status}): ${detail}`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf('\n');
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf('\n');
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        const chunk = JSON.parse(payload) as StreamChunk;
        const token = clean(chunk.choices?.[0]?.delta?.content ?? '');
        if (!token) continue;
        full += token;
        onToken(token);
      }
    }
  } finally {
    reader.releaseLock();
  }
  return full.trim();
}

export async function chatJson(messages: LlmMessage[], options: ChatOptions = {}): Promise<unknown> {
  // groq json mode rejects requests whose messages never mention json, so guarantee the word is present
  const hasJson = messages.some((message) => (message.content ?? '').toLowerCase().includes('json'));
  const withHint: LlmMessage[] = hasJson ? messages : [{ role: 'system', content: 'Respond with json only.' }, ...messages];
  const { content } = await chat(withHint, { ...options, json: true });
  // json mode can still wrap output in prose, so slice between the outer braces before parsing
  const start = content.indexOf('{');
  const end = content.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('Model did not return json.');
  return JSON.parse(content.slice(start, end + 1));
}
