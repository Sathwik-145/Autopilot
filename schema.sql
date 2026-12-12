-- Autopilot database. Supabase -> SQL Editor -> New query -> paste all -> Run.
-- Safe to run again: it only adds what is missing and keeps your existing data.

create extension if not exists pgcrypto;

-- ---------- tables ----------
create table if not exists profiles(
  id uuid primary key references auth.users on delete cascade,
  email text, role text not null default 'user', created_at timestamptz default now());
alter table profiles add column if not exists full_name text;

create table if not exists accounts(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  platform text not null check(platform in('youtube','instagram')),
  name text not null, niche text, created_at timestamptz default now());
alter table accounts add column if not exists handle text;
alter table accounts add column if not exists email text;            -- Google / Instagram login email of this channel
alter table accounts add column if not exists language text default 'English';
alter table accounts add column if not exists audience text;
alter table accounts add column if not exists zapier_hook text;      -- webhook that uploads to THIS channel
alter table accounts add column if not exists drive_folder text;     -- Google Drive folder with ready videos
alter table accounts add column if not exists notify boolean default true;

create table if not exists automations(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  account_id uuid not null references accounts on delete cascade,
  name text not null,
  format text not null default 'short' check(format in('video','short','reel','post')),
  topic text not null,
  style text,
  cta text,
  video_source text not null default 'drive' check(video_source in('drive','ai','manual')),
  approval text not null default 'auto' check(approval in('auto','review')),
  days int[] not null default '{0,1,2,3,4,5,6}',
  run_time text not null default '09:00',
  timezone text not null default 'Asia/Kolkata',
  per_run int not null default 1 check(per_run between 1 and 10),
  active boolean not null default true,
  next_run_at timestamptz,
  last_run_at timestamptz,
  created_at timestamptz default now());

alter table automations add column if not exists writer text not null default 'auto';
alter table automations add column if not exists theme text not null default 'midnight';
alter table automations add column if not exists music boolean not null default true;
alter table automations drop constraint if exists automations_video_source_check;
alter table automations add constraint automations_video_source_check check(video_source in('studio','library','drive','ai','manual'));
alter table automations drop constraint if exists automations_writer_check;
alter table automations add constraint automations_writer_check check(writer in('auto','chat'));
alter table automations alter column video_source set default 'studio';

create table if not exists posts(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  account_id uuid references accounts on delete cascade,
  format text default 'video', prompt text, title text, description text, tags text[],
  pinned_comment text, video_url text, publish_at timestamptz,
  status text not null default 'pending_generation', error text, created_at timestamptz default now());
alter table posts add column if not exists automation_id uuid references automations on delete set null;
alter table posts add column if not exists script text;
alter table posts add column if not exists hashtags text[];
alter table posts add column if not exists thumbnail_text text;
alter table posts add column if not exists video_prompt text;
alter table posts add column if not exists video_source text default 'drive';
alter table posts add column if not exists needs_review boolean default false;
alter table posts add column if not exists published_url text;
alter table posts add column if not exists callback_token text default encode(gen_random_bytes(16),'hex');
alter table posts add column if not exists updated_at timestamptz default now();
alter table posts add column if not exists scenes jsonb;
alter table posts add column if not exists writer text default 'auto';
alter table posts add column if not exists theme text default 'midnight';
alter table posts add column if not exists music boolean default true;
alter table posts alter column video_source set default 'studio';
update posts set callback_token=encode(gen_random_bytes(16),'hex') where callback_token is null;

-- Your own uploaded videos. Runs with the "library" source take the oldest unused one for the account.
create table if not exists library_videos(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  account_id uuid references accounts on delete cascade,   -- null = any account
  name text, path text not null, url text not null, size bigint,
  post_id uuid,                                            -- set when a post uses it
  used_at timestamptz,
  created_at timestamptz default now());

create table if not exists activity(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  post_id uuid references posts on delete cascade,
  automation_id uuid references automations on delete set null,
  level text not null default 'info',
  message text not null,
  created_at timestamptz default now());

create table if not exists user_secrets(
  user_id uuid primary key references auth.users on delete cascade,
  anthropic_key text, zapier_hook text);
alter table user_secrets add column if not exists video_hook text;

alter table library_videos drop constraint if exists library_videos_post_id_fkey;
alter table library_videos add constraint library_videos_post_id_fkey foreign key(post_id) references posts on delete set null;
create index if not exists posts_status_idx on posts(status,publish_at);
create index if not exists automations_due_idx on automations(active,next_run_at);
create index if not exists library_free_idx on library_videos(user_id,post_id,created_at);
create index if not exists activity_user_idx on activity(user_id,created_at desc);

-- ---------- functions ----------
create or replace function touch_updated() returns trigger language plpgsql as $$begin new.updated_at=now();return new;end$$;
drop trigger if exists posts_touch on posts;
create trigger posts_touch before update on posts for each row execute function touch_updated();

create or replace function is_admin() returns boolean language sql security definer stable set search_path=public as
$$select exists(select 1 from profiles where id=auth.uid() and role='admin')$$;

create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path=public as
$$begin insert into profiles(id,email) values(new.id,new.email) on conflict do nothing;return new;end$$;
drop trigger if exists on_signup on auth.users;
create trigger on_signup after insert on auth.users for each row execute function handle_new_user();
insert into profiles(id,email) select id,email from auth.users on conflict do nothing;

-- Keys are write-only from the browser. Empty string = keep the saved value, '-' = clear it.
create or replace function save_settings(k text,z text,v text) returns void language sql security definer set search_path=public as $$
insert into user_secrets(user_id,anthropic_key,zapier_hook,video_hook)
values(auth.uid(),nullif(nullif(k,''),'-'),nullif(nullif(z,''),'-'),nullif(nullif(v,''),'-'))
on conflict(user_id) do update set
  anthropic_key=case when k='-' then null else coalesce(nullif(k,''),user_secrets.anthropic_key) end,
  zapier_hook =case when z='-' then null else coalesce(nullif(z,''),user_secrets.zapier_hook) end,
  video_hook  =case when v='-' then null else coalesce(nullif(v,''),user_secrets.video_hook) end$$;

-- Tells the browser which keys are saved, without ever returning them.
create or replace function settings_status() returns json language sql security definer stable set search_path=public as $$
select json_build_object(
  'claude', coalesce((select anthropic_key is not null from user_secrets where user_id=auth.uid()),false),
  'zapier', coalesce((select zapier_hook  is not null from user_secrets where user_id=auth.uid()),false),
  'video',  coalesce((select video_hook   is not null from user_secrets where user_id=auth.uid()),false))$$;

revoke execute on function save_settings(text,text,text) from public, anon;
revoke execute on function settings_status() from public, anon;
grant execute on function save_settings(text,text,text) to authenticated;
grant execute on function settings_status() to authenticated;

-- ---------- row level security ----------
alter table profiles enable row level security;
alter table accounts enable row level security;
alter table automations enable row level security;
alter table posts enable row level security;
alter table activity enable row level security;
alter table library_videos enable row level security;
alter table user_secrets enable row level security;

drop policy if exists "own profile" on profiles;
drop policy if exists "own accounts" on accounts;
drop policy if exists "own automations" on automations;
drop policy if exists "own posts" on posts;
drop policy if exists "own activity" on activity;
drop policy if exists "own library" on library_videos;
create policy "own profile" on profiles for select using(id=auth.uid() or is_admin());
create policy "own accounts" on accounts for all using(user_id=auth.uid() or is_admin()) with check(user_id=auth.uid());
create policy "own automations" on automations for all using(user_id=auth.uid() or is_admin()) with check(user_id=auth.uid());
create policy "own posts" on posts for all using(user_id=auth.uid() or is_admin()) with check(user_id=auth.uid());
create policy "own library" on library_videos for all using(user_id=auth.uid() or is_admin()) with check(user_id=auth.uid());
create policy "own activity" on activity for select using(user_id=auth.uid() or is_admin());
-- user_secrets has no policy on purpose: only the Worker (secret key) can read it.

-- ---------- video storage (built-in 2D studio uploads here) ----------
-- Public bucket so Zapier/YouTube/Instagram can download the finished MP4. Each user writes only to their own folder.
insert into storage.buckets(id,name,public,file_size_limit) values('videos','videos',true,52428800)
on conflict(id) do update set public=true;
drop policy if exists "videos read" on storage.objects;
drop policy if exists "videos insert own" on storage.objects;
drop policy if exists "videos update own" on storage.objects;
drop policy if exists "videos delete own" on storage.objects;
create policy "videos read" on storage.objects for select using(bucket_id='videos');
create policy "videos insert own" on storage.objects for insert to authenticated with check(bucket_id='videos' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "videos update own" on storage.objects for update to authenticated using(bucket_id='videos' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "videos delete own" on storage.objects for delete to authenticated using(bucket_id='videos' and (storage.foldername(name))[1]=auth.uid()::text);

-- Make yourself admin after signing up:
--   update profiles set role='admin' where email='you@example.com';
