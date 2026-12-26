# Context-Aware Enterprise Coding Agent

Turn company PDFs into a private, cited knowledge base with streaming answers and a tool-using coding agent.

## the problem

Company knowledge is trapped in PDFs, and generic chatbots answer from memory instead of the source. Teams need answers grounded in their own documents with page-level citations and strict per-user isolation. They also need an agent that can inspect and write code in a workspace without exposing the host filesystem.

## how it works

1. **Sign in with a magic link.** Supabase Auth emails a one-time link and the browser keeps the session JWT. Every API request sends `Authorization: Bearer <jwt>`; the server validates it with `auth.getUser`, then creates a request-scoped Supabase client carrying that JWT so Postgres RLS enforces `owner_id = auth.uid()`.
2. **Upload a PDF (up to 4 MB).** `pdf-parse` extracts text page by page; each page is chunked at 500 words with 50 words of overlap so every chunk carries its page number.
3. **Embed before writing.** Gemini `gemini-embedding-2` (768 dimensions) embeds all chunks before any database or storage write, so a missing API key never leaves half-indexed rows. The document row, chunks, and private `company-docs` PDF are then stored under the owner's folder.
4. **Ask a question.** `/api/chat` applies an Upstash Redis sliding-window limit (20 requests/minute) and checks auth. It embeds the question, calls `match_chunks` for the top 5 chunks by cosine distance, and drops every chunk with distance `>= 0.35`.
5. **Stream a grounded answer.** If no chunk passes the threshold the server emits a fixed `NO_CONTEXT` fallback instead of letting the model guess. Otherwise Groq streams tokens over SSE (`token` events), followed by a `final` event with source document names and pages. The prompt requires inline `[p. N]` citations.
6. **Run the agent path.** `/api/agent` runs a planner that writes up to 5 steps, an executor that calls real MCP tools, and a formatter. Up to 3 planner-executor rounds run before a forced final answer. Tool failures return `{ ok: false }` so the loop records them and continues, and every MCP path is confined to the agent workspace by a path-traversal guard.
7. **Retry safely.** Groq and Gemini requests retry up to 3 times on 429/5xx, honoring `Retry-After` (or the provider's "try again in" hint) capped at 15 seconds.

## architecture

```text
Browser (Next.js app router, Tailwind)
  │  magic link ──────────────► Supabase Auth (JWT)
  │  Authorization: Bearer JWT
  ├─ POST /api/upload ─► rate/auth ─► pdf-parse per page ─► chunk per page
  │                                    └─► Gemini embeddings (embed before write)
  │                                          └─► documents + chunks + Storage (RLS owner_id = auth.uid())
  ├─ POST /api/chat (SSE) ─► rate/auth ─► embed query ─► match_chunks (top 5, distance < 0.35)
  │                                          └─► NO_CONTEXT fallback OR Groq stream ─► token events ─► final sources
  └─ POST /api/agent ─► rate/auth ─► planner ─► executor ─► MCP client ⇄ in-memory transport ⇄ MCP server
                                                      │                                         ├─ read_file
                                                      │                                         ├─ search_codebase
                                                      │                                         └─ write_code (workspace-only)
                                                      └─► formatter ─► JSON (up to 3 rounds, forced final)

lib/llm (Groq) · lib/rag/embedder (Gemini + pgvector) · lib/db (Supabase) · lib/http/rate-limit (Upstash Redis) · lib/mcp (MCP SDK)
```

## tech stack

![Next.js](https://img.shields.io/badge/Next.js-14.2.35-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9.2-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4.19-06B6D4?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase_JS-2.121.0-3FCF8E?logo=supabase&logoColor=white)
![pgvector](https://img.shields.io/badge/pgvector-0.8-336791)
![Groq](https://img.shields.io/badge/Groq-gpt--oss--120b-F55036)
![Gemini](https://img.shields.io/badge/Gemini-gemini--embedding--2-4285F4?logo=googlegemini&logoColor=white)
![pdf-parse](https://img.shields.io/badge/pdf--parse-2.4.5-EF4444)
![Upstash](https://img.shields.io/badge/Upstash_Ratelimit-2.2.4-00E9A3?logo=upstash&logoColor=black)
![MCP SDK](https://img.shields.io/badge/MCP_SDK-1.32.3-1F2937)

## benchmarks

Run date: pending · Chat model: `openai/gpt-oss-120b` · Embedding model: `gemini-embedding-2` (768 dims) · 20 fixed questions across 2 sample PDFs (`docs/sample-company-policy.pdf`, `docs/sample-engineering-runbook.pdf`).

> Benchmark execution is currently blocked: the configured Groq organization has reached its 100 requests/day limit. `eval/results.json` records this status and contains no fabricated metrics. Re-run `npm run eval` with a key from an available Groq organization to populate the table.

| Metric | Result | How it is measured |
| --- | ---: | --- |
| Precision@5 | blocked | Average share of top-5 chunks from the ground-truth document page(s); missing slots count as zero. |
| LLM-judge groundedness | blocked | Share of answers judged fully supported by retrieved sources (or a valid no-context refusal). |
| Citation accuracy | blocked | Share of emitted `[p. N]` citations that match the ground-truth page(s). |
| Chat latency p50 / p95 | blocked | Retrieval + Groq SSE answer streaming per question. |
| Agent average iterations | blocked | Mean planner-executor rounds per question (excluding forced final). |
| Agent 3-round completion | blocked | Share of questions finished without a forced final answer. |
| Agent tool success | blocked | Successful MCP tool calls. |
| Indexing throughput | blocked | End-to-end PDF extract → per-page chunk → embed → store for a 30-page PDF. |

The eval harness (`npm run eval`, `scripts/eval.ts`) calls the real Groq and Gemini APIs and writes `eval/results.json`. It mirrors `match_chunks` with an in-memory cosine index so the benchmark can run without seeding a Supabase project; the 30-page indexing run uses the same ingest pipeline on a generated PDF. The two-document fixture yields roughly one chunk per page, so single-page questions cap precision@5 at `0.20`. Groq calls are paced (`EVAL_GROQ_INTERVAL_MS`, default `6400`) so a free-tier 10 requests/minute limit does not abort the run; expect roughly 10–15 minutes for a full benchmark.

## setup

1. **Create a free Supabase project.** Copy the Project URL and publishable/anon key from **Settings → API Keys**.
2. **Run the schema.** Open **SQL Editor**, paste [`supabase/schema.sql`](supabase/schema.sql), and run it. It enables pgvector, creates `documents`/`chunks` with `owner_id`, adds `auth.uid()` RLS policies, creates the distance-returning `match_chunks`, and makes the private `company-docs` bucket with uploader-folder-only storage policies. Re-running the script resets `documents` and `chunks`.
3. **Enable magic-link auth.** Under **Authentication → Providers → Email**, keep Email enabled and allow new users to sign up. Under **Authentication → URL Configuration**, set the Site URL to `http://localhost:3000` and add `http://localhost:3000/**` to redirect URLs. No passwords are stored by the app.
4. **Get free API keys.**
   - Supabase: Project URL + publishable/anon key (database, auth, storage).
   - Gemini: API key from [Google AI Studio](https://aistudio.google.com/apikey) for embeddings.
   - Groq: API key from [Groq Console](https://console.groq.com/keys) for chat.
   - Upstash Redis: REST URL + token from [Upstash Console](https://console.upstash.com) for the shared rate limiter. Production requires both variables; local dev skips the limiter when they are empty.
5. **Configure environment.** Copy `.env.example` to `.env.local` and fill in:

   | Variable | Required | Notes |
   | --- | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase project URL. |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Supabase publishable/anon key. |
   | `GEMINI_API_KEY` | yes | Embeddings. |
   | `GEMINI_EMBED_MODEL` | no | Defaults to `gemini-embedding-2`. |
   | `GROQ_API_KEY` | yes | Chat and agent. |
   | `GROQ_MODEL` | no | Defaults to `openai/gpt-oss-120b`. |
   | `UPSTASH_REDIS_REST_URL` | production | Shared rate-limit store. |
   | `UPSTASH_REDIS_REST_TOKEN` | production | Shared rate-limit store. |
   | `AGENT_WORKSPACE` | no | Defaults to `.agent-workspace`; on Vercel use `/tmp/agent-workspace` since only `/tmp` is writable. |

6. **Install and run.**

   ```bash
   npm install
   npm run dev
   ```

   Open `http://localhost:3000`, sign in with a magic link, upload a PDF, then ask questions. Run `npm run eval` to regenerate `eval/results.json`; `npm run typecheck`, `npm run lint`, and `npm run build` match CI (`.github/workflows/ci.yml`).

## demo

![Demo placeholder](docs/demo.gif)

> Placeholder: record a 20-second clip showing a magic-link sign-in, a PDF upload, and a streamed answer with cited sources, then save it as `docs/demo.gif`.

## roadmap

- OCR for scanned PDFs and table-aware extraction.
- Hybrid keyword + vector retrieval and a reranker for multi-page questions.
- Conversation memory and follow-up questions over the same document set.
- Persist agent runs, evaluation history, and human feedback for reranking.
- Deployment guide and a live hosted demo.
