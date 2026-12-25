# Context-Aware Enterprise Coding Agent

Upload company PDFs and receive document-grounded answers with cited source pages.

## Setup

1. Run the SQL in `supabase/schema.sql` in the Supabase SQL editor.
2. Create a Supabase project, pgvector database, and private `company-docs` bucket.
3. Copy `.env.example` to `.env` and add the required environment values.
4. Install dependencies and start the app.

```powershell
npm install
npm run dev
```

Open `http://localhost:3000`.

## Environment

Set these names in `.env` or the deployment environment:

- `GROQ_API_KEY`
- `GEMINI_API_KEY`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Never commit `.env` or add API keys to source control.

## Tech stack

- Next.js 14 app router
- TypeScript
- Tailwind CSS
- Supabase database, pgvector, and storage
- Groq chat
- Gemini embeddings
- pdf-parse

## Work in progress

- Harden enterprise authentication and document access controls.
- Add OCR for scanned PDFs.
- Improve retrieval evaluation and citation precision.
