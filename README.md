# Context-Aware Enterprise Coding Agent

Day 1: upload a company PDF, ask a question, and get an answer citing the source page.
Day 2 (CE-002): a planner breaks the request into steps, an executor runs them with MCP-style tools, and the chat shows the plan before the answer.

## How it works

1. `components/upload.tsx` posts the PDF to `POST /api/upload`.
2. `lib/rag/ingest.ts` extracts text page by page with `unpdf`, splits each page into chunks, embeds them in batches of 100, uploads the PDF to `company-docs`, and writes the `documents` / `chunks` rows.
3. `components/chat.tsx` posts a question to `POST /api/agent` (the day 1 `POST /api/chat` route still works).
4. `lib/rag/retriever.ts` embeds the question and calls the `match_chunks` RPC for the top 5 cosine matches.
5. `lib/agent/planner.ts` receives the request and retrieved chunks and returns strict JSON `{"steps":[{"action":"explain|write_code|search_docs","detail":"..."}]}`.
6. `lib/agent/executor.ts` runs the steps with `lib/mcp/tools.ts` (`read_file`, `search_codebase` stub, `write_code`), then returns the final answer and generated code block. Tool failures come back as `ok: false`, get noted, and the run keeps going.
7. `app/api/agent/route.ts` repeats planner -> executor for up to 3 rounds. If a round asks for replanning, the next planner round gets its notes. After 3 rounds it forces a tool-free final answer.
8. `components/thinking.tsx` shows each round's planner steps in an expandable Thinking panel before the answer, followed by the code block (when generated) and source chips.

Every external call lives in `lib/`: `lib/llm/client.ts` wraps all Groq chat and tool calls (planner, executor, legacy chat), `lib/db/*` covers Supabase, and `lib/rag/embedder.ts` covers Gemini. API routes only validate input and call those wrappers.

## Agent API

`POST /api/agent` with `{ "question": "..." }` returns:

```json
{
  "answer": "final answer text",
  "code": "raw generated code, or empty string",
  "sources": [{ "documentId": "...", "documentName": "handbook.pdf", "page": 1 }],
  "iterations": [
    { "iteration": 1, "steps": [{ "action": "write_code", "detail": "..." }], "status": "done", "notes": "..." }
  ]
}
```

`status` is `done`, `needs_replan`, or `forced` (final answer forced after 3 rounds).

## Tools

- `read_file`: reads a relative text file from the agent workspace.
- `search_codebase`: stub for now; says there is no code index yet and returns ok so the executor continues.
- `write_code`: writes generated code to a relative path in `.agent-workspace/` (gitignored). Paths that escape the workspace are rejected. Set `AGENT_WORKSPACE` to move the folder.

## Setup

1. Run [`supabase/schema.sql`](supabase/schema.sql) once in the Supabase SQL editor. It creates `documents`, `chunks`, the HNSW index, the `match_chunks` RPC, the `company-docs` bucket, and the grants / RLS policies the publishable key needs.
2. Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `GROQ_MODEL`. Optional: `SUPABASE_SERVICE_ROLE_KEY` (used instead of the anon key), `GEMINI_EMBED_MODEL`, `AGENT_WORKSPACE`.
3. Run `npm install`, then `npm run dev`, open http://localhost:3000, upload a text-based PDF, and ask a question or request code.

## Where the brief changed to stay working

- Embeddings use **`gemini-embedding-2`** (1536 dimensions) instead of `text-embedding-004`. Google shut `text-embedding-004` down on 14 Jan 2026. Override with `GEMINI_EMBED_MODEL` if needed.
- All Groq calls use the model in `GROQ_MODEL` (`openai/gpt-oss-120b` default) instead of `llama-3.3-70b`. Groq no longer lists `llama-3.3-70b-versatile` for the provided key (verified: model_not_found).
- Chunk size is 500 tokens with 50 tokens of overlap, approximated as whitespace-separated words, to avoid shipping a tokenizer.
- A malformed planner JSON falls back to one `explain` step, and `lib/llm/client.ts` waits and retries up to 3 times on Groq 429 / 5xx responses because the free tier caps at 8k tokens per minute.

## Tradeoffs

- **Access model:** the app calls Supabase from the server with the publishable (anon) key, so the schema grants `select` / `insert` on `documents`, `chunks` and `company-docs` to `anon`. RLS blocks updates and deletes, but anyone with the key can read and add documents. Before real company data goes in, add Supabase Auth, scope policies by user or org, and put `SUPABASE_SERVICE_ROLE_KEY` (server-only) in `.env.local`.
- **Scanned PDFs:** only text-based PDFs are indexed; image-only PDFs return a clear error (OCR is not part of day 1).
- **Upload size:** the whole PDF goes through one request; Vercel Hobby caps request bodies at ~4.5 MB, so larger files need direct-to-storage uploads later.
- **Original files:** stored in the private `company-docs` bucket as `<document_id>.pdf`.
- **Agent loop:** up to 3 planner-executor rounds, then a tool-free forced final answer. Tools are sandboxed to `.agent-workspace/`; `search_codebase` is a stub until a real code index exists.

## Files

```
app/api/chat/route.ts        question -> cited answer (day 1)
app/api/upload/route.ts      pdf upload -> indexed document
app/api/agent/route.ts       planner -> executor loop, max 3 rounds then forced final
app/layout.tsx               root layout and metadata
app/page.tsx                 upload + agent chat screen
app/globals.css              styles, thinking panel and code block
components/upload.tsx        drag-and-drop pdf upload
components/chat.tsx          message list, /api/agent call, code block, input
components/thinking.tsx      expandable planner-step panel
lib/llm/client.ts            Groq chat/tool wrapper, json mode, retries
lib/mcp/tools.ts             read_file, search_codebase stub, write_code
lib/agent/types.ts           plan, execution and api response types
lib/agent/context.ts         shared chunk and plan formatters
lib/agent/prompts.ts         planner, executor, formatter and force-final prompts
lib/agent/planner.ts         strict json plan generation and validation
lib/agent/executor.ts        tool-calling executor and forced final answer
lib/agent/result.ts          tool argument, result and citation parsing
lib/ai/groq.ts               day 1 cited answer via lib/llm/client.ts
lib/db/client.ts             singleton Supabase client
lib/db/store.ts              storage upload and table writes
lib/rag/chunker.ts           500-token chunks, 50-token overlap
lib/rag/embedder.ts          Gemini batch embeddings, retry once
lib/rag/ingest.ts            pdf -> text -> chunks -> embeddings -> rows
lib/rag/retriever.ts         cosine search via match_chunks RPC, top 5
supabase/schema.sql          tables, index, RPC, bucket, policies
```

## Checks

Run `npm run typecheck`, `npm run lint` and `npm run build`.
