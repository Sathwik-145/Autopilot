-- Run in Supabase: SQL Editor -> New query -> paste -> Run (safe to re-run)
create table if not exists profiles(id uuid primary key references auth.users on delete cascade,email text,role text not null default 'user',created_at timestamptz default now());
create table if not exists accounts(id uuid primary key default gen_random_uuid(),user_id uuid not null default auth.uid() references auth.users on delete cascade,platform text not null check(platform in('youtube','instagram')),name text not null,niche text,created_at timestamptz default now());
create table if not exists posts(id uuid primary key default gen_random_uuid(),user_id uuid not null default auth.uid() references auth.users on delete cascade,account_id uuid references accounts on delete cascade,format text default 'video',prompt text,title text,description text,tags text[],pinned_comment text,video_url text,publish_at timestamptz,status text not null default 'pending_generation',error text,created_at timestamptz default now());
create table if not exists user_secrets(user_id uuid primary key references auth.users on delete cascade,anthropic_key text,zapier_hook text);
create index if not exists posts_status_idx on posts(status,publish_at);
create or replace function is_admin() returns boolean language sql security definer stable set search_path=public as $$select exists(select 1 from profiles where id=auth.uid() and role='admin')$$;
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$begin insert into profiles(id,email) values(new.id,new.email) on conflict do nothing;return new;end$$;
drop trigger if exists on_signup on auth.users;
create trigger on_signup after insert on auth.users for each row execute function handle_new_user();
insert into profiles(id,email) select id,email from auth.users on conflict do nothing;
create or replace function save_secrets(k text,z text) returns void language sql security definer set search_path=public as $$
insert into user_secrets(user_id,anthropic_key,zapier_hook) values(auth.uid(),nullif(k,''),nullif(z,'')) on conflict(user_id) do update set anthropic_key=coalesce(nullif(k,''),user_secrets.anthropic_key),zapier_hook=coalesce(nullif(z,''),user_secrets.zapier_hook)$$;
revoke execute on function save_secrets(text,text) from public, anon;
grant execute on function save_secrets(text,text) to authenticated;
alter table profiles enable row level security;alter table accounts enable row level security;alter table posts enable row level security;alter table user_secrets enable row level security;
drop policy if exists "own profile" on profiles;
drop policy if exists "own accounts" on accounts;
drop policy if exists "own posts" on posts;
create policy "own profile" on profiles for select using(id=auth.uid() or is_admin());
create policy "own accounts" on accounts for all using(user_id=auth.uid() or is_admin()) with check(user_id=auth.uid());
create policy "own posts" on posts for all using(user_id=auth.uid() or is_admin()) with check(user_id=auth.uid());
-- Make yourself admin after signing up:  update profiles set role='admin' where email='you@example.com';
