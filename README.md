# Context-Aware Enterprise Coding Agent

Day 1: upload a company PDF in the browser, ask a question in chat, and get an answer that cites the source page.

## How it works

1. `components/upload.tsx` posts the PDF to `POST /api/upload`.
2. `lib/rag/ingest.ts` extracts text page by page with `unpdf`, splits each page into chunks, embeds the chunks in batches of 100, uploads the PDF to the `company-docs` bucket, and writes the `documents` / `chunks` rows.
3. `components/chat.tsx` posts a question to `POST /api/chat`.
4. `lib/rag/retriever.ts` embeds the question, calls the `match_chunks` RPC for the top 5 cosine matches, and dedupes sources to document + page.
5. `lib/ai/groq.ts` sends those chunks to Groq as context and returns the answer with citations.

Every external call lives in `lib/`: `lib/db/*` for Supabase, `lib/rag/embedder.ts` for Gemini, `lib/ai/groq.ts` for Groq. API routes only validate input and call those wrappers.

## Setup

1. Run [`supabase/schema.sql`](supabase/schema.sql) once in the Supabase SQL editor. It creates `documents`, `chunks`, the HNSW index, the `match_chunks` RPC, the `company-docs` bucket, and the grants / RLS policies the publishable key needs.
2. Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `GEMINI_API_KEY`
   - `GROQ_API_KEY` and `GROQ_MODEL`
   - optional: `SUPABASE_SERVICE_ROLE_KEY` (used instead of the anon key when set), `GEMINI_EMBED_MODEL`
3. Install and run:

   ```bash
   npm install
   npm run dev
   ```

4. Open http://localhost:3000, upload a text-based PDF, then ask a question about it.

## Where the brief changed to stay working

- Embeddings use **`gemini-embedding-2`** (1536 dimensions) instead of `text-embedding-004`. Google shut `text-embedding-004` down on 14 Jan 2026. Override with `GEMINI_EMBED_MODEL` if you need a different model.
- Chat uses the model in `GROQ_MODEL` (`openai/gpt-oss-120b`), with the same value as its default. The brief asked for `llama-3.3-70b`, but Groq no longer lists `llama-3.3-70b-versatile` as available for the provided key.
- Chunk size is 500 tokens with 50 tokens of overlap, approximated as whitespace-separated words. It avoids shipping a tokenizer and 500 words stays well inside the embedding model's input limit.

## Day 1 tradeoffs

- **Access model:** the app calls Supabase from the server with the publishable (anon) key, so the schema grants `select` / `insert` on `documents`, `chunks` and `company-docs` to `anon`. RLS blocks updates and deletes, but anyone with the key can read and add documents. Before real company data goes in, add Supabase Auth, scope policies by user or org, and put `SUPABASE_SERVICE_ROLE_KEY` (server-only) in `.env.local`.
- **Scanned PDFs:** only text-based PDFs are indexed. Image-only PDFs return a clear error; OCR is not part of day 1.
- **Upload size:** the whole PDF goes through one request. Vercel's Hobby plan caps request bodies at ~4.5 MB, so larger files will need direct-to-storage uploads later.
- **Original files:** stored in the private `company-docs` bucket as `<document_id>.pdf`.

## Files

```
app/api/chat/route.ts     question -> answer + sources
app/api/upload/route.ts   pdf upload -> indexed document
app/layout.tsx            root layout and metadata
app/page.tsx              upload + chat screen
app/globals.css           styles
components/upload.tsx     drag-and-drop pdf upload
components/chat.tsx       message list, input, source chips
lib/db/client.ts          singleton Supabase client
lib/db/store.ts           storage upload and table writes
lib/rag/chunker.ts        500-token chunks, 50-token overlap
lib/rag/embedder.ts       Gemini batch embeddings, retry once
lib/rag/ingest.ts         pdf -> text -> chunks -> embeddings -> rows
lib/rag/retriever.ts      cosine search via match_chunks RPC, top 5
lib/ai/groq.ts            Groq chat completion with source context
supabase/schema.sql       tables, index, RPC, bucket, policies
```

## Checks

```bash
npm run typecheck
npm run lint
npm run build
```
