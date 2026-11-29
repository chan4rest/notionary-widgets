begin;

alter table public.songs
  alter column youtube_url drop not null,
  add column if not exists audio_url text,
  add column if not exists audio_path text;

alter table public.songs
  drop constraint if exists notionary_one_audio_source,
  add constraint notionary_one_audio_source
    check (audio_url is null or audio_path is null);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('song-audio', 'song-audio', false, 20971520, array['audio/mpeg','audio/mp4'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists notionary_audio_owner on storage.objects;
create policy notionary_audio_owner on storage.objects
  for all to authenticated
  using (
    bucket_id = 'song-audio' and owner_id = (select auth.uid()::text)
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  )
  with check (
    bucket_id = 'song-audio' and owner_id = (select auth.uid()::text)
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists notionary_audio_owner_limit on storage.objects;
create policy notionary_audio_owner_limit on storage.objects
  as restrictive for all to public
  using (
    bucket_id <> 'song-audio' or (
      owner_id = (select auth.uid()::text)
      and (storage.foldername(name))[1] = (select auth.uid()::text)
    )
  )
  with check (
    bucket_id <> 'song-audio' or (
      owner_id = (select auth.uid()::text)
      and (storage.foldername(name))[1] = (select auth.uid()::text)
    )
  );

commit;
