-- day 1 schema: run once in the supabase dashboard sql editor

create schema if not exists extensions;
create extension if not exists vector with schema extensions;

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  content text not null,
  embedding extensions.vector(1536) not null,
  page_number int not null
);

-- hnsw gives good recall on an empty table, unlike ivfflat which needs rows to train on
create index if not exists chunks_embedding_hnsw on public.chunks using hnsw (embedding extensions.vector_cosine_ops);

-- cosine similarity search with the document name joined in so the ui can cite a page
create or replace function public.match_chunks(
  query_embedding extensions.vector(1536),
  match_count int default 5
)
returns table (
  id uuid,
  document_id uuid,
  document_name text,
  content text,
  page_number int,
  similarity double precision
)
language sql
stable
set search_path = public, extensions
as $$
  select
    c.id,
    c.document_id,
    d.name as document_name,
    c.content,
    c.page_number,
    1 - (c.embedding <=> query_embedding) as similarity
  from public.chunks c
  join public.documents d on d.id = c.document_id
  order by c.embedding <=> query_embedding
  limit greatest(least(match_count, 50), 1);
$$;

-- the app uses the publishable key from the server, so anon needs explicit table and function access
grant usage on schema public, extensions to anon, authenticated;
grant select, insert on public.documents, public.chunks to anon, authenticated;
grant execute on function public.match_chunks(extensions.vector, int) to anon, authenticated;

-- rls is on so anon can only read and add rows, never update or delete them
alter table public.documents enable row level security;
alter table public.chunks enable row level security;

drop policy if exists "documents are readable" on public.documents;
create policy "documents are readable" on public.documents
  for select to anon, authenticated using (true);

drop policy if exists "documents are insertable" on public.documents;
create policy "documents are insertable" on public.documents
  for insert to anon, authenticated with check (true);

drop policy if exists "chunks are readable" on public.chunks;
create policy "chunks are readable" on public.chunks
  for select to anon, authenticated using (true);

drop policy if exists "chunks are insertable" on public.chunks;
create policy "chunks are insertable" on public.chunks
  for insert to anon, authenticated with check (true);

-- keep the original pdfs in a private bucket
insert into storage.buckets (id, name, public)
values ('company-docs', 'company-docs', false)
on conflict (id) do nothing;

drop policy if exists "company docs are uploadable" on storage.objects;
create policy "company docs are uploadable" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'company-docs');

drop policy if exists "company docs are readable" on storage.objects;
create policy "company docs are readable" on storage.objects
  for select to anon, authenticated using (bucket_id = 'company-docs');
