-- The Coded Adventures: database schema
-- Run once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to re-run for the policies if you adjust them (drop and recreate them first).

-- ---------------------------------------------------------------
-- Profiles: one row per user, holds the public username
-- ---------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);

-- Create a profile automatically when someone registers.
-- The username comes from the sign-up form (raw_user_meta_data.username).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, username)
  values (new.id, lower(new.raw_user_meta_data ->> 'username'));
  return new;
end;
$$;

-- The trigger runs as the function owner; nobody should call it over the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------
-- Articles: anyone can read, only logged-in users can publish
-- ---------------------------------------------------------------
create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  author_username text not null,
  title text not null check (char_length(title) between 1 and 200),
  content text not null check (char_length(content) between 1 and 10000),
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.articles enable row level security;

-- Profiles: usernames are public; users can only create their own row (the trigger does this)
drop policy if exists "profiles are public" on public.profiles;
create policy "profiles are public"
  on public.profiles for select
  using (true);

-- Articles: anyone (logged in or not) can read
drop policy if exists "articles are public" on public.articles;
create policy "articles are public"
  on public.articles for select
  using (true);

-- Articles: logged-in users can publish, only as themselves and with their own username
drop policy if exists "logged-in users publish as themselves" on public.articles;
create policy "logged-in users publish as themselves"
  on public.articles for insert
  to authenticated
  with check (
    auth.uid() = author_id
    and author_username = (select p.username from public.profiles p where p.id = auth.uid())
  );

-- ---------------------------------------------------------------
-- Storage: attachments bucket (public read, logged-in upload into own folder)
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('attachments', 'attachments', true)
on conflict (id) do nothing;

drop policy if exists "attachments are viewable" on storage.objects;
create policy "attachments are viewable"
  on storage.objects for select
  using (bucket_id = 'attachments');

drop policy if exists "logged-in users upload to own folder" on storage.objects;
create policy "logged-in users upload to own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ---------------------------------------------------------------
-- Edit and delete (authors only), with last-modified timestamp
-- ---------------------------------------------------------------
alter table public.articles add column if not exists updated_at timestamptz not null default now();

create or replace function public.set_article_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists articles_set_updated_at on public.articles;
create trigger articles_set_updated_at
  before update on public.articles
  for each row execute function public.set_article_updated_at();

drop policy if exists "authors edit own articles" on public.articles;
create policy "authors edit own articles"
  on public.articles for update
  to authenticated
  using (auth.uid() = author_id)
  with check (
    auth.uid() = author_id
    and author_username = (select p.username from public.profiles p where p.id = auth.uid())
  );

drop policy if exists "authors delete own articles" on public.articles;
create policy "authors delete own articles"
  on public.articles for delete
  to authenticated
  using (auth.uid() = author_id);

drop policy if exists "authors delete own attachments" on storage.objects;
create policy "authors delete own attachments"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );


-- ---------------------------------------------------------------
-- Resources: anyone can read; logged-in users add their own
-- ---------------------------------------------------------------
create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  author_username text not null,
  type text not null check (char_length(type) between 1 and 30),
  tags text[] not null default '{}',
  title text not null check (char_length(title) between 1 and 100),
  description text not null check (char_length(description) between 1 and 500),
  url text not null check (char_length(url) <= 2048 and url ~* '^https?://[^\s]+$'),
  created_at timestamptz not null default now(),
  constraint resources_tags_allowed check (tags <@ array['AI','Data Structure','DevOps','Cloud','Web Development']::text[])
);

alter table public.resources enable row level security;

drop policy if exists "resources are public" on public.resources;
create policy "resources are public"
  on public.resources for select
  using (true);

drop policy if exists "logged-in users add resources as themselves" on public.resources;
create policy "logged-in users add resources as themselves"
  on public.resources for insert
  to authenticated
  with check (
    auth.uid() = author_id
    and author_username = (select p.username from public.profiles p where p.id = auth.uid())
  );

drop policy if exists "authors delete own resources" on public.resources;
create policy "authors delete own resources"
  on public.resources for delete
  to authenticated
  using (auth.uid() = author_id);


-- ---------------------------------------------------------------
-- Site settings, user limit and admin (applied to the live project)
-- ---------------------------------------------------------------
create table if not exists public.site_settings (
  key text primary key,
  value integer not null
);
insert into public.site_settings (key, value) values ('max_users', 10) on conflict (key) do nothing;
alter table public.site_settings enable row level security;
drop policy if exists "settings are public" on public.site_settings;
create policy "settings are public" on public.site_settings for select using (true);

alter table public.profiles add column if not exists is_admin boolean not null default false;
update public.profiles set is_admin = true where username = 'codey';

-- Users may change only their own bio and picture (not username or is_admin)
revoke update on public.profiles from authenticated;
grant update (bio, avatar_url) on public.profiles to authenticated;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false)
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(42);
  if (select count(*) from public.profiles) >= (select value from public.site_settings where key = 'max_users') then
    raise exception 'Sorry, the user quota is full at the moment. Please try again later.' using errcode = 'P0001';
  end if;
  insert into public.profiles (id, username)
  values (new.id, lower(new.raw_user_meta_data ->> 'username'));
  return new;
end;
$$;

create or replace function public.registration_status() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'open', (select count(*) from public.profiles) < (select value from public.site_settings where key = 'max_users'),
    'max_users', (select value from public.site_settings where key = 'max_users')
  )
$$;

create or replace function public.admin_set_max_users(n integer) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  if n < 1 or n > 100000 then raise exception 'Enter a number between 1 and 100000'; end if;
  update public.site_settings set value = n where key = 'max_users';
end;
$$;

create or replace function public.admin_list_users()
returns table (id uuid, username text, email text, created_at timestamptz, is_admin boolean, articles bigint, resources bigint)
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  return query
    select p.id, p.username, u.email::text, p.created_at, p.is_admin,
      (select count(*) from public.articles a where a.author_id = p.id),
      (select count(*) from public.resources r where r.author_id = p.id)
    from public.profiles p
    left join auth.users u on u.id = p.id
    order by p.created_at desc;
end;
$$;

create or replace function public.admin_delete_user(uid uuid) returns void
language plpgsql security definer set search_path = public, auth, storage as $$
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  if uid = auth.uid() then raise exception 'You cannot delete your own admin account'; end if;
  if exists (select 1 from public.profiles where id = uid and is_admin) then
    raise exception 'Admin accounts cannot be deleted';
  end if;
  delete from storage.objects where bucket_id in ('attachments', 'avatars') and (storage.foldername(name))[1] = uid::text;
  delete from auth.users where id = uid;
end;
$$;

revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.admin_set_max_users(integer) from public, anon;
revoke execute on function public.admin_list_users() from public, anon;
revoke execute on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_set_max_users(integer) to authenticated;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;
grant execute on function public.registration_status() to anon, authenticated;
