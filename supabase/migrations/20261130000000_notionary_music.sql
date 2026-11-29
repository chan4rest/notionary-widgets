begin;

create table if not exists public.songs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  artist text not null,
  youtube_url text not null,
  thumbnail_url text,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.songs enable row level security;
revoke all on public.songs from public, anon, authenticated;
grant select, insert, update, delete on public.songs to authenticated;
create index if not exists notionary_songs_owner_order
  on public.songs(user_id, position, created_at, id);

drop policy if exists notionary_songs_owner on public.songs;
create policy notionary_songs_owner on public.songs
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- A restrictive policy keeps existing permissive policies from widening access.
drop policy if exists notionary_songs_owner_limit on public.songs;
create policy notionary_songs_owner_limit on public.songs
  as restrictive for all to public
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create or replace function public.notionary_append_song()
returns trigger
language plpgsql
security invoker set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text, 704));
  select coalesce(max(song.position), -1) + 1 into new.position
  from public.songs as song where song.user_id = new.user_id;
  return new;
end;
$$;

drop trigger if exists notionary_append_song on public.songs;
create trigger notionary_append_song before insert on public.songs
  for each row execute function public.notionary_append_song();

create or replace function public.notionary_move_song(song_id text, direction integer)
returns void
language plpgsql
security invoker set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  ordered_ids text[];
  source_index integer;
  target_index integer;
  other_id text;
begin
  if owner_id is null or direction is null or direction not in (-1, 1) then
    raise exception 'Invalid playlist move';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text, 704));
  select array_agg(song.id::text order by song.position, song.created_at, song.id)
    into ordered_ids from public.songs as song where song.user_id = owner_id;
  source_index := array_position(ordered_ids, song_id);
  if source_index is null then
    raise exception 'Song not found';
  end if;
  target_index := source_index + direction;
  if target_index < 1 or target_index > cardinality(ordered_ids) then
    return;
  end if;
  other_id := ordered_ids[target_index];
  ordered_ids[target_index] := song_id;
  ordered_ids[source_index] := other_id;
  update public.songs as song
  set position = (ordered.seq - 1)::integer
  from unnest(ordered_ids) with ordinality as ordered(id, seq)
  where song.user_id = owner_id and song.id::text = ordered.id
    and song.position is distinct from (ordered.seq - 1)::integer;
end;
$$;

revoke all on function public.notionary_move_song(text, integer) from public, anon;
grant execute on function public.notionary_move_song(text, integer) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('song-thumbnails', 'song-thumbnails', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists notionary_thumbnails_owner on storage.objects;
create policy notionary_thumbnails_owner on storage.objects
  for all to authenticated
  using (bucket_id = 'song-thumbnails' and owner_id = (select auth.uid()::text))
  with check (
    bucket_id = 'song-thumbnails' and owner_id = (select auth.uid()::text)
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists notionary_thumbnails_insert_limit on storage.objects;
create policy notionary_thumbnails_insert_limit on storage.objects
  as restrictive for insert to public with check (
    bucket_id <> 'song-thumbnails' or
    (owner_id = (select auth.uid()::text) and (storage.foldername(name))[1] = (select auth.uid()::text))
  );
drop policy if exists notionary_thumbnails_update_limit on storage.objects;
create policy notionary_thumbnails_update_limit on storage.objects
  as restrictive for update to public
  using (bucket_id <> 'song-thumbnails' or owner_id = (select auth.uid()::text))
  with check (
    bucket_id <> 'song-thumbnails' or
    (owner_id = (select auth.uid()::text) and (storage.foldername(name))[1] = (select auth.uid()::text))
  );
drop policy if exists notionary_thumbnails_delete_limit on storage.objects;
create policy notionary_thumbnails_delete_limit on storage.objects
  as restrictive for delete to public
  using (bucket_id <> 'song-thumbnails' or owner_id = (select auth.uid()::text));

commit;
