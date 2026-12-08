-- The Coded Adventures: second setup script (run after schema.sql).
-- Adds: login with username, profile picture and bio, likes, comments.
-- Already applied to the live project.

-- Log in with username or email: resolves a username to its email only.
create or replace function public.email_for_username(p_username text)
returns text
language sql
security definer
stable
set search_path = public, auth
as $$
  select u.email::text
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.username = lower(p_username)
  limit 1;
$$;

revoke all on function public.email_for_username(text) from public;
grant execute on function public.email_for_username(text) to anon, authenticated;

-- Profile picture and bio (bio up to 160 characters)
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists bio text check (char_length(bio) <= 160);

drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Usernames never change after registration (keeps article authorship consistent)
revoke update (username) on public.profiles from authenticated, anon;

-- Avatars bucket
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "avatars are viewable" on storage.objects;
create policy "avatars are viewable"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "users manage own avatar" on storage.objects;
create policy "users manage own avatar"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- Likes
create table if not exists public.article_likes (
  article_id uuid not null references public.articles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (article_id, user_id)
);
alter table public.article_likes enable row level security;

drop policy if exists "likes are public" on public.article_likes;
create policy "likes are public" on public.article_likes for select using (true);

drop policy if exists "users like as themselves" on public.article_likes;
create policy "users like as themselves" on public.article_likes for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "users remove own likes" on public.article_likes;
create policy "users remove own likes" on public.article_likes for delete to authenticated using (auth.uid() = user_id);

-- Comments
create table if not exists public.article_comments (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
alter table public.article_comments enable row level security;

drop policy if exists "comments are public" on public.article_comments;
create policy "comments are public" on public.article_comments for select using (true);

drop policy if exists "users comment as themselves" on public.article_comments;
create policy "users comment as themselves" on public.article_comments for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "users delete own comments" on public.article_comments;
create policy "users delete own comments" on public.article_comments for delete to authenticated using (auth.uid() = user_id);
