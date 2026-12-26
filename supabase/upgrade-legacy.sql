-- One-time upgrade for the legacy empty 768-dimensional installation.
-- NOT NULL will abort if there are ownerless records. Never guess their owners.
begin;
alter table public.documents add column owner_id uuid references auth.users(id) on delete cascade;
alter table public.chunks add column owner_id uuid references auth.users(id) on delete cascade;
alter table public.documents alter column owner_id set not null, alter column owner_id set default auth.uid(), add unique(id,owner_id);
alter table public.chunks alter column owner_id set not null, alter column owner_id set default auth.uid(), add foreign key(document_id,owner_id) references public.documents(id,owner_id) on delete cascade;
create index chunks_owner_id_idx on public.chunks(owner_id);
alter table public.documents enable row level security;
alter table public.chunks enable row level security;
alter policy "documents readable" on public.documents to authenticated using(owner_id=auth.uid());
alter policy "documents insertable" on public.documents to authenticated with check(owner_id=auth.uid());
alter policy "chunks readable" on public.chunks to authenticated using(owner_id=auth.uid());
alter policy "chunks insertable" on public.chunks to authenticated with check(owner_id=auth.uid());
alter policy "company docs readable" on storage.objects to authenticated using(bucket_id='company-docs' and (storage.foldername(name))[1]=auth.uid()::text);
alter policy "company docs uploadable" on storage.objects to authenticated with check(bucket_id='company-docs' and (storage.foldername(name))[1]=auth.uid()::text);
alter policy "company docs are readable" on storage.objects to authenticated using(bucket_id='company-docs' and (storage.foldername(name))[1]=auth.uid()::text);
alter policy "company docs are uploadable" on storage.objects to authenticated with check(bucket_id='company-docs' and (storage.foldername(name))[1]=auth.uid()::text);
revoke all on public.documents, public.chunks from public,anon,authenticated;
grant select,insert on public.documents,public.chunks to authenticated;
alter function public.match_chunks(extensions.vector,integer) rename to match_chunks_legacy;
revoke execute on function public.match_chunks_legacy(extensions.vector,integer) from public,anon,authenticated;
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

revoke execute on function public.match_chunks(extensions.vector,integer) from public,anon;
grant execute on function public.match_chunks(extensions.vector,integer) to authenticated;
grant usage on schema public,extensions to authenticated;
notify pgrst,'reload schema';
commit;
