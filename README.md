# Context-Aware Enterprise Coding Agent

![Next.js](https://img.shields.io/badge/Next.js_14-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white)
![pgvector](https://img.shields.io/badge/pgvector-336791)
![Groq](https://img.shields.io/badge/Groq-F55036)
![Gemini](https://img.shields.io/badge/Gemini-4285F4?logo=googlegemini&logoColor=white)
![pdf-parse](https://img.shields.io/badge/pdf--parse-EF4444)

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
