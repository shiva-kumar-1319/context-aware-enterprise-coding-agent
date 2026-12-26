# Context-Aware Enterprise Coding Agent

![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-14.2.35-111111?logo=nextdotjs)
![React](https://img.shields.io/badge/React-18.3.1-20232A?logo=react)
![Node.js](https://img.shields.io/badge/Node.js-24.x-417E38?logo=nodedotjs&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4.19-0369A1?logo=tailwindcss&logoColor=white)
![Supabase JS](https://img.shields.io/badge/Supabase_JS-2.121.0-14532D?logo=supabase)
![MCP SDK](https://img.shields.io/badge/MCP_SDK-1.32.3-262626?logo=modelcontextprotocol)
![PDF Parse](https://img.shields.io/badge/pdf--parse-2.4.5-B91C1C?logo=files)
![Upstash](https://img.shields.io/badge/Upstash_Ratelimit-2.2.4-065F46?logo=upstash)
![Zod](https://img.shields.io/badge/Zod-4.6.7-3068B7?logo=zod)

**Turn a company policy into a cited answer or a working code change.** Upload a PDF, ask which rule applies, then have the agent implement that rule in a private workspace.

[Open the live app](https://shiva-gamma-orcin.vercel.app) · [Sample policy](public/orion-release-policy.pdf) · [Benchmarks](#benchmarks) · [Architecture](#architecture) · [Setup](#setup)

## Try it

1. Sign in by email and select **Add sample PDF**. This stores the fictional Orion policy in your account.
2. In **Documents**, ask “How many approvals does an Orion release need?” Page 1 specifies two distinct reviewers.
3. In **Coding agent**, ask “Write rollback.ts with a shouldRollback(errorPercent) function based on the Orion policy. Read it back and cite the rule.”
4. Inspect the code and tool results. Page 2 says the rate must **exceed** 2%, so exactly 2% should return false. Copy any code you want to keep before the serverless workspace expires.

## What I built

| Component | Implementation |
| --- | --- |
| [Document ingestion](lib/rag/ingest.ts) | Extract text by page, split into 500-word windows with 50-word overlap, embed before storing, and retain the original PDF in private storage. |
| [Retrieval](lib/rag/retriever.ts) | Search PostgreSQL with pgvector cosine distance. Keep up to five matches below 0.35 and combine duplicate page references. |
| [Document chat](lib/rag/answer.ts) | Stream tokens over server-sent events. Return a fixed response without calling the chat model when no evidence qualifies. Show retrieved pages separately from model-written citations. |
| [Coding agent](lib/agent/run.ts) | Plan, execute and format results in up to three rounds. The MCP server provides file search, read and write tools. Generated code is displayed without running it on the host. |
| [Access controls](supabase/schema.sql) | Validate Supabase sessions, scope rows and storage folders to the signed-in user, and isolate agent files by user ID. |
| [Model routing](lib/llm/client.ts) | On HTTP 429, try a second Groq model before streaming starts. Skip exhausted models for the provider's retry window on that instance. |

## Architecture

```mermaid
flowchart TD
    UI["Next.js • React workspace"] --> AUTH["Supabase Auth • verified user ID"]
    AUTH --> UP["POST /api/upload"]
    AUTH --> LIMIT["Chat and agent rate limit"]
    LIMIT --> CHAT["POST /api/chat"]
    LIMIT --> AG["POST /api/agent"]
    UP --> PDF["Page extraction and chunking"]
    UP --> STORE["Private PDF storage"]
    PDF --> EMB["Gemini embedding 2 • 768 dimensions"]
    EMB --> DB["PostgreSQL • pgvector • owner policies"]
    CHAT --> RET["Embed query and retrieve evidence"]
    AG --> RET
    RET --> DB
    RET --> QA["Chat • evidence check"]
    QA --> EMPTY["No evidence • fixed response"]
    QA --> STREAM["With evidence • streamed answer and pages"]
    RET --> PLAN["Agent • planner and executor"]
    PLAN <--> MCP["MCP • search / read / write"]
    MCP --> FS["Per-user temporary workspace"]
    PLAN --> FORMAT["Answer, code and tool outcomes"]
    STREAM --> ROUTER["Groq • GPT-OSS 120B"]
    PLAN --> ROUTER
    ROUTER -->|HTTP 429| FALLBACK["Groq • GPT-OSS 20B"]
```

## Benchmarks

| Test | Measured result | Scope |
| --- | --- | --- |
| [Handwritten retrieval set](eval/retrieval.json) | **80% top-1** (16/20), **85% top-5** (17/20) | Two sample PDFs, ten pages, 20 fixed questions |
| [Synthetic retrieval set](eval/scale.json) | **97.5% top-1** (195/200), **99.5% top-5** (199/200) | 100 generated PDFs, 200 pages, 200 templated questions |
| [Workspace load](eval/workspace.json) | **1,500 operations** in 452 ms, 110 ms p95 per three-operation round | 100 concurrent local workspaces, 500 verified reads after writes, 500 cross-owner attempts denied |
| [Live Groq failover](eval/agent-check.json) | One 429 followed by seven successful fallback requests. Chat took 759 ms and the agent took 3,856 ms. | One supplied policy excerpt, streamed citation and verified saved comparison. All three MCP tools succeeded. |
| [Automated tests](tests/core.test.ts) | **17 tests** including a 1,000-request simulated quota outage | Local tests with mocked provider errors. Only two upstream attempts during that sequential outage. |

A retrieval hit means an expected document page appeared at the specified rank or better. Both retrieval runs use real Gemini vectors and exact in-memory cosine ranking. They measure page retrieval separately from generated answer quality and hosted database latency.

The synthetic set pairs ten fictional system names with ten service roles. Each PDF contains one release rule and one incident rule. Queries repeat the system and role names, which makes this an easier matching task than open-ended questions. The two datasets are not a before-and-after comparison. PDF generation and extraction took 710 ms, 400 embeddings took 308.9 s including quota pacing and retries, and local ranking took 65 ms for all 200 queries.

The workspace test runs on one Windows machine with Node 24.16.0. Its p95 covers a write, read and rejected cross-owner read. The live agent check uses a single synthetic example and checks the saved TypeScript text without executing it. Inline citation formatting varied across trials. Retrieved pages remain visible in the UI.

## Setup

1. Install Node.js 24 and run `npm ci`.
2. On a **fresh** Supabase project, run [schema.sql](supabase/schema.sql) in SQL Editor. The [legacy upgrade](supabase/upgrade-legacy.sql) targets the specific empty legacy schema only. Do not run both.
3. Enable email authentication and allow the exact production origin and `http://localhost:3000` in Supabase URL Configuration.
4. Copy [.env.example](.env.example) to `.env.local` and set the variables below. Keep all secrets outside version control.
5. Run `npm run dev` and open [localhost](http://localhost:3000). For Vercel, configure the same variables in project settings and deploy with Node 24.

| Configuration | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase project URL and public client key |
| `GEMINI_API_KEY`, `GEMINI_EMBED_MODEL` | Embeddings, default `gemini-embedding-2`. Reindex documents if changing embedding models. |
| `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_FALLBACK_MODEL` | Generation, default `openai/gpt-oss-120b` then `openai/gpt-oss-20b`. Set the fallback to an empty string to disable it. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Optional shared sliding window of 20 requests per minute per IP per route. Without both settings, limits are instance-local. |
| `AGENT_WORKSPACE` | Local workspace root, default `.agent-workspace`. Vercel uses temporary storage. |

## Reproduce the results

```bash
npm test
npm run typecheck
npm run lint
npm run build
npm run eval:workspace
```

The following commands consume API quota. Run them separately to reduce contention.

| Command | What it measures |
| --- | --- |
| `npm run eval:retrieval` | Expected-page ranks on the fixed questions |
| `npm run eval:scale` | Synthetic PDF extraction, batched embeddings and page retrieval |
| `npm run eval:agent` | Streaming, provider status codes, MCP operations and a saved rollback condition |
| `npm run eval` | Optional full generation and judge suite. The [last recorded run](eval/results.json) hit a provider quota, so aggregate groundedness and agent completion rates remain unmeasured. |

## Operating limits

- Text PDFs up to 4 MB. Scans need OCR first. Embeddings consume Gemini quota even when submitted in batches.
- A fallback cannot add provider quota. If both models are unavailable, the app returns a retry message. A stream that has already started is never replayed.
- The Vercel workspace is temporary. User-specific paths restrict filesystem tools, but the app does not provide an execution sandbox.
- CI runs tests, type checks, lint and the production build on pushes to main and on pull requests.
