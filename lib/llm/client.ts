const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_MODEL = 'llama-3.3-70b-versatile';
const MAX_ATTEMPTS = 3;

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

type ApiResponse = {
  choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[];
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function retryDelay(res: Response, detail: string): number {
  const header = Number(res.headers.get('retry-after'));
  const match = /try again in ([\d.]+)s/i.exec(detail);
  const seconds = header > 0 ? header : match ? Number(match[1]) : 2;
  // cap the wait so a bad header cannot hold a route open forever
  return Math.min((seconds > 0 ? seconds : 2) * 1000 + 500, 15000);
}

export async function chat(messages: LlmMessage[], options: ChatOptions = {}): Promise<ChatResult> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error('GROQ_API_KEY is missing; add it to .env.local');

  const body = JSON.stringify({
    model: process.env.GROQ_MODEL ?? DEFAULT_MODEL,
    temperature: options.temperature ?? 0.2,
    max_tokens: options.maxTokens,
    messages,
    ...(options.json ? { response_format: { type: 'json_object' } } : {}),
    ...(options.tools ? { tools: options.tools, tool_choice: options.toolChoice ?? 'auto' } : {}),
  });

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const res = await fetch(GROQ_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body,
    });
    if (res.ok) {
      const data = (await res.json()) as ApiResponse;
      const message = data.choices?.[0]?.message;
      // gpt-oss pads numbers with narrow no-break spaces, which break page tags and json, so normalise them
      const content = (message?.content ?? '').replace(/[\u00a0\u202f]/g, ' ').trim();
      return { content, toolCalls: message?.tool_calls ?? [] };
    }

    const detail = await res.text();
    // the free tier is 8k tokens per minute, so honour groq's wait hint instead of failing the request
    if ((res.status === 429 || res.status >= 500) && attempt < MAX_ATTEMPTS) {
      await sleep(retryDelay(res, detail));
      continue;
    }
    throw new Error(`Groq chat failed (${res.status}): ${detail}`);
  }

  throw new Error('Groq chat failed after retries.');
}

export async function ask(prompt: string, context: string): Promise<string> {
  const messages: LlmMessage[] = [
    { role: 'system', content: 'Answer only from the supplied context. Cite relevant pages using [Page N].' },
    { role: 'user', content: `Context:\n${context}\n\nQuestion:\n${prompt}` },
  ];
  return chatText(messages);
}

export async function chatText(messages: LlmMessage[], options: ChatOptions = {}): Promise<string> {
  const { content } = await chat(messages, options);
  return content;
}

export async function chatJson(messages: LlmMessage[], options: ChatOptions = {}): Promise<unknown> {
  const text = await chatText(messages, { ...options, json: true });
  // json mode can still wrap output in prose, so slice between the outer braces before parsing
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('Model did not return json.');
  return JSON.parse(text.slice(start, end + 1));
}
