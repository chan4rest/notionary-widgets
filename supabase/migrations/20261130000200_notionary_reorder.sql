begin;

create or replace function public.notionary_reorder_song(song_id text, anchor_id text, move_after boolean)
returns void
language plpgsql
security invoker set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  ordered_ids text[];
  remaining_ids text[];
  insertion_index integer;
begin
  if owner_id is null or song_id is null or anchor_id is null
    or move_after is null or song_id = anchor_id then
    raise exception 'Invalid playlist move';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text, 704));
  select array_agg(song.id::text order by song.position, song.created_at, song.id)
    into ordered_ids from public.songs as song where song.user_id = owner_id;
  if array_position(ordered_ids, song_id) is null or array_position(ordered_ids, anchor_id) is null then
    raise exception 'Song not found';
  end if;

  remaining_ids := array_remove(ordered_ids, song_id);
  insertion_index := array_position(remaining_ids, anchor_id) + case when move_after then 1 else 0 end;
  ordered_ids := remaining_ids[:insertion_index - 1] || array[song_id] || remaining_ids[insertion_index:];

  update public.songs as song
  set position = (ordered.seq - 1)::integer
  from unnest(ordered_ids) with ordinality as ordered(id, seq)
  where song.user_id = owner_id and song.id::text = ordered.id
    and song.position is distinct from (ordered.seq - 1)::integer;
end;
$$;

revoke all on function public.notionary_reorder_song(text, text, boolean) from public, anon;
grant execute on function public.notionary_reorder_song(text, text, boolean) to authenticated;

commit;
