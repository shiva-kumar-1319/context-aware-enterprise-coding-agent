create schema if not exists extensions;
create extension if not exists vector with schema extensions;

-- setup resets app tables; documents and chunks are derived from uploaded pdfs
drop function if exists public.match_chunks(extensions.vector, int);
drop table if exists public.chunks;
drop table if exists public.documents;

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table public.chunks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  document_id uuid not null,
  content text not null,
  page_number int not null,
  embedding extensions.vector(768) not null,
  -- composite fk keeps a chunk's owner aligned with its document's owner for rls
  foreign key (document_id, owner_id) references public.documents(id, owner_id) on delete cascade
);

create index chunks_document_id_idx on public.chunks (document_id);
create index chunks_owner_id_idx on public.chunks (owner_id);
create index chunks_embedding_idx on public.chunks using hnsw (embedding extensions.vector_cosine_ops);

insert into storage.buckets (id, name, public)
values ('company-docs', 'company-docs', false)
on conflict (id) do nothing;

create function public.match_chunks(
  query_embedding extensions.vector(768),
  match_count int
)
returns table (
  id uuid,
  document_id uuid,
  content text,
  page_number int,
  distance double precision
)
language sql
stable
set search_path = public, extensions
as $$
  select
    c.id,
    c.document_id,
    c.content,
    c.page_number,
    (c.embedding <=> query_embedding)::double precision as distance
  from public.chunks c
  where c.owner_id = auth.uid()
  order by c.embedding <=> query_embedding
  limit greatest(least(match_count, 50), 1);
$$;

alter table public.documents enable row level security;
alter table public.chunks enable row level security;

drop policy if exists "documents owner read" on public.documents;
create policy "documents owner read" on public.documents for select to authenticated using (owner_id = auth.uid());
drop policy if exists "documents owner insert" on public.documents;
create policy "documents owner insert" on public.documents for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "documents owner delete" on public.documents;
create policy "documents owner delete" on public.documents for delete to authenticated using (owner_id = auth.uid());
drop policy if exists "chunks owner read" on public.chunks;
create policy "chunks owner read" on public.chunks for select to authenticated using (owner_id = auth.uid());
drop policy if exists "chunks owner insert" on public.chunks;
create policy "chunks owner insert" on public.chunks for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "chunks owner delete" on public.chunks;
create policy "chunks owner delete" on public.chunks for delete to authenticated using (owner_id = auth.uid());

-- remove the old permissive storage policies before scoping objects to the uploader's folder
drop policy if exists "company docs uploadable" on storage.objects;
drop policy if exists "company docs readable" on storage.objects;
drop policy if exists "company docs owner upload" on storage.objects;
create policy "company docs owner upload" on storage.objects for insert to authenticated with check (bucket_id = 'company-docs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "company docs owner read" on storage.objects;
create policy "company docs owner read" on storage.objects for select to authenticated using (bucket_id = 'company-docs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "company docs owner delete" on storage.objects;
create policy "company docs owner delete" on storage.objects for delete to authenticated using (bucket_id = 'company-docs' and (storage.foldername(name))[1] = auth.uid()::text);

revoke all on public.documents, public.chunks from anon, authenticated;
grant select, insert, delete on public.documents, public.chunks to authenticated;
revoke execute on function public.match_chunks(extensions.vector, int) from public, anon;
grant execute on function public.match_chunks(extensions.vector, int) to authenticated;
grant usage on schema public, extensions to authenticated;
