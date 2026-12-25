create schema if not exists extensions;
create extension if not exists vector with schema extensions;

drop function if exists public.match_chunks(extensions.vector, int);
drop table if exists public.chunks;
drop table if exists public.documents;

create table public.documents (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  created_at timestamptz default now()
);

create table public.chunks (
  id uuid default gen_random_uuid() primary key,
  document_id uuid references public.documents(id) on delete cascade,
  content text,
  page_number int,
  embedding extensions.vector(768)
);

insert into storage.buckets (id, name, public)
values ('company-docs', 'company-docs', false)
on conflict (id) do nothing;

create function public.match_chunks(
  query_embedding extensions.vector(768),
  match_count int
)
returns setof public.chunks
language sql
stable
as $$
  select *
  from public.chunks
  order by embedding <=> query_embedding
  limit greatest(least(match_count, 50), 1);
$$;

alter table public.documents enable row level security;
alter table public.chunks enable row level security;

drop policy if exists "documents readable" on public.documents;
create policy "documents readable" on public.documents for select to anon, authenticated using (true);
drop policy if exists "documents insertable" on public.documents;
create policy "documents insertable" on public.documents for insert to anon, authenticated with check (true);
drop policy if exists "chunks readable" on public.chunks;
create policy "chunks readable" on public.chunks for select to anon, authenticated using (true);
drop policy if exists "chunks insertable" on public.chunks;
create policy "chunks insertable" on public.chunks for insert to anon, authenticated with check (true);

drop policy if exists "company docs uploadable" on storage.objects;
create policy "company docs uploadable" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'company-docs');
drop policy if exists "company docs readable" on storage.objects;
create policy "company docs readable" on storage.objects
  for select to anon, authenticated using (bucket_id = 'company-docs');

grant usage on schema public, extensions to anon, authenticated;
grant select, insert on public.documents, public.chunks to anon, authenticated;
grant execute on function public.match_chunks(extensions.vector, int) to anon, authenticated;
