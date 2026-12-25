# Context-Aware Enterprise Coding Agent
Upload a company pdf, ask a question, or request code: a planner splits the work into steps, an executor runs mcp-style tools, and answers cite the page they came from.

![Demo](docs/demo.gif) <!-- demo gif placeholder: record upload -> question or code request -> open Thinking -> answer, then save as docs/demo.gif -->

![Next.js 14](https://img.shields.io/badge/Next.js-14-black?logo=nextdotjs) ![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript) ![Supabase](https://img.shields.io/badge/Supabase-pgvector-3ecf8e?logo=supabase) ![Groq](https://img.shields.io/badge/Groq-gpt--oss--120b-f55036) ![Gemini](https://img.shields.io/badge/Gemini-embeddings-4285f4?logo=google) ![Vercel](https://img.shields.io/badge/Deploy-Vercel-black?logo=vercel)
## Architecture
```text
[UI: upload.tsx · chat.tsx · thinking.tsx]
   | POST /api/upload (multipart pdf)
   | POST /api/agent  (question / request)
   v
[API routes: zod validation · 20 req/min per ip rate limit]
   | embed question -> top 5 chunks
   v
[Retrieval: Gemini embeddings + Supabase pgvector match_chunks]
   | request + chunks
   v
[Planner: Groq json plan] -> steps -> [Executor: Groq tool loop + json formatter]
                                            | tool calls              | answer / code
                                            v                         v
                        [MCP tools: read_file · search_codebase · write_code]   [Chat UI: Thinking panel + cited answer]
                                            | reads / writes
                                            v
                        [Supabase: documents + chunks tables · company-docs bucket]
```
## How it works
1. `components/upload.tsx` posts a pdf (4 MB max) to `POST /api/upload`; zod checks the `file` field, type and size.
2. `lib/rag/ingest.ts` extracts text page by page with `unpdf` (pinned external in `next.config.js` for serverless).
3. `lib/rag/chunker.ts` splits each page into ~500-word chunks with 50-word overlap.
4. `lib/rag/embedder.ts` embeds chunks with Gemini (`gemini-embedding-2`, 1536 dims) in batches of 100; `lib/db/store.ts` saves rows and the pdf to `company-docs`.
5. `components/chat.tsx` posts a question or code request to `POST /api/agent` (`POST /api/chat` remains for day 1 cited answers).
6. `lib/rag/retriever.ts` embeds the question and calls the `match_chunks` RPC for the top 5 cosine matches.
7. `lib/agent/planner.ts` (Groq) returns strict json steps restricted to `explain`, `write_code`, `search_docs`; malformed plans fall back to one `explain` step.
8. `lib/agent/executor.ts` executes the plan with `lib/mcp/tools.ts` (`read_file`, `search_codebase` stub, `write_code`), records tool failures without crashing, and formats json `answer` / `code` / `notes`.
9. `app/api/agent/route.ts` repeats planner -> executor for up to 3 rounds, passing notes back on `needs_replan`, then forces a tool-free final answer.
10. `components/thinking.tsx` shows each round's steps in an expandable Thinking panel above the answer, followed by the code block and page source chips.
11. Every Groq call (planner, executor, formatter, legacy chat) goes through `lib/llm/client.ts`; chat and agent routes share the in-memory 20 req/min per ip rate limit.

## Setup
### 1. Supabase (free)
1. Create a project at https://supabase.com (or `npx supabase init`).
2. Open **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql). It enables the `vector` extension, creates 2 tables (`documents`, `chunks`) with an HNSW index and `match_chunks` RPC, creates 1 private bucket (`company-docs`), and adds RLS + grants for the publishable key.
3. Copy the project URL and `anon` / publishable key from **Project Settings -> API** (or **Connect**). Leave any service role key server-only.

### 2. Free API keys
- Gemini embeddings: create a key at https://aistudio.google.com/app/apikey
- Groq chat / planner / executor: create a key at https://console.groq.com/keys
### 3. Local run (Node.js 24.x, see `engines` in `package.json`)
```bash
cp .env.example .env.local   # fill in the values below
npm install
npm run dev                  # http://localhost:3000
```
Upload a text-based pdf, then ask a question or request code (for example "Write a TypeScript function for leave accrual and save it as leave.ts"). Image-only pdfs need OCR and return a clear error.
## Environment variables
Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are exposed to the browser (Supabase requires both); every other variable is read only in server modules. Never commit `.env.local`.

| Variable | Required | Example placeholder | Notes |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | `https://your-ref.supabase.co` | public project url |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | `sb_publishable_xxxxxxxxxxxxxxxx` | public key, RLS-restricted |
| `SUPABASE_SERVICE_ROLE_KEY` | no | `sb_secret_xxxxxxxxxxxxxxxx` | server-only, used instead of the anon key when set |
| `GEMINI_API_KEY` | yes | `AIzaSyxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx` | server-only |
| `GEMINI_EMBED_MODEL` | no | `gemini-embedding-2` | embedding model override |
| `GROQ_API_KEY` | yes | `gsk_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx` | server-only |
| `GROQ_MODEL` | no | `openai/gpt-oss-120b` | default Groq chat / tool model |
| `AGENT_WORKSPACE` | no | `/tmp/agent-workspace` on Vercel, `.agent-workspace` local | server-only `write_code` sandbox; Vercel only writes to `/tmp` (ephemeral) |

## Deploy to Vercel
1. Push this repo to GitHub (`main`).
2. Open https://vercel.com/new, **Import** `shiva-kumar-1319/context-aware-enterprise-coding-agent` (or run `npx vercel link` then `npx vercel --prod`).
3. Keep defaults: Framework `Next.js`, Root `.`, Build `npm run build`, Output `.next`; Node.js `24.x` (from `engines`, or choose it in **Settings -> General**).
4. In **Settings -> Environment Variables**, add every variable from the table for Production (and Preview if needed). Do not upload `.env.local`; it is gitignored.
5. Click **Deploy**, then open the deployment url and run the upload -> ask flow.

`next.config.js` keeps `unpdf` external and traces its bundled pdf.js files into `/api/upload`; both `/api/upload` and `/api/agent` declare `maxDuration = 60`. The rate limiter lives in function memory, so limits are per instance on Vercel; use Upstash / Vercel KV for a global quota. `write_code` output under `/tmp` does not persist between invocations.

## API
- `POST /api/upload`: multipart `file`, pdf up to 4 MB; returns `{ id, name, pages, chunks }`.
- `POST /api/agent`: json `{ "question": "..." }` or `{ "request": "..." }` (1-2000 chars); returns `{ answer, code, sources, iterations }`.
- `POST /api/chat`: json `{ "question": "..." }`; returns `{ answer, sources }`.
- Chat routes answer `429` with `Retry-After` after 20 requests/minute per ip; invalid input returns `400` with `{ "error": "..." }`.
## Benchmarks
> Placeholders until measured on your own documents and eval questions. Replace every `TBD` value.

| Metric | Current placeholder | How to measure |
| --- | --- | --- |
| Retrieval accuracy (recall@5) | `0.xx` (TBD) | Build `eval/questions.json` with 20+ `{ question, documentName, page }` rows. Run each question through `retrieveChunks` in `lib/rag/retriever.ts` (or log chunks returned by `/api/agent`) and count questions where an expected page appears in the top 5. `recall@5 = hits / questions`; add top-1 accuracy or MRR if useful. |
| Citation accuracy | `xx%` (TBD) | Check every `[p. N]` in answers against the expected page. Automated: compare cited pages with the eval page; manual: spot-check 10 answers for claims supported by the cited chunk. |
| Answer latency p50 / p95 | `x.x s / x.x s` (TBD) | Time `POST /api/agent` end-to-end for 20+ requests (`curl -w "%{time_total}"` or `performance.now()` around fetch) after warm-up, then take p50/p95. Log stage timings (embedding + retrieval, planner, executor tool turns, formatter) to find the bottleneck. |
| Upload to indexed time | `xx s` (TBD) | Time `POST /api/upload` for a 4-page pdf (extract + embed + store); record page/chunk counts alongside it because Gemini batch count dominates. |

## Deviations, tradeoffs and security
- **Models:** embeddings use `gemini-embedding-2` (1536 dims) because `text-embedding-004` was shut down; all Groq calls use `GROQ_MODEL` (default `openai/gpt-oss-120b`) because this key no longer has access to `llama-3.3-70b-versatile`. Chunk size approximates 500 tokens as whitespace words to avoid shipping a tokenizer.
- **Access model:** with the publishable key, RLS grants read/insert on `documents`, `chunks` and `company-docs` to anon; anyone holding the key can read and add documents. Add Supabase Auth with user/org policies before putting real company data in, and set `SUPABASE_SERVICE_ROLE_KEY` only on the server if you need to bypass RLS.
- **Uploads and parsing:** the pdf goes through one request (Vercel body cap ~4.5 MB, schema caps 4 MB; larger files need direct-to-storage uploads). Scanned pdfs need OCR. `search_codebase` is a stub until a code index exists.
- **Agent loop:** max 3 planner-executor rounds with notes passed forward, then a tool-free forced final answer. Tools are sandboxed to `AGENT_WORKSPACE`; path traversal and absolute paths are rejected.
- **Checks:** `npm run typecheck`, `npm run lint`, `npm run build`.
