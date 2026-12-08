-- The Coded Adventures: third setup script (run after 002_social.sql).
-- Adds: replies to comments, "Clock it", user-created resources (type, tags, title, description, link).
-- Already applied to the live project. The resources block matches schema.sql.

-- Replies: one level deep (a reply points at a top-level comment)
alter table public.article_comments add column if not exists parent_id uuid references public.article_comments (id) on delete cascade;

-- Clock it
create table if not exists public.article_clocks (
  article_id uuid not null references public.articles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (article_id, user_id)
);
alter table public.article_clocks enable row level security;

drop policy if exists "clocks are public" on public.article_clocks;
create policy "clocks are public" on public.article_clocks for select using (true);

drop policy if exists "users clock as themselves" on public.article_clocks;
create policy "users clock as themselves" on public.article_clocks for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "users unclock own" on public.article_clocks;
create policy "users unclock own" on public.article_clocks for delete to authenticated using (auth.uid() = user_id);

-- User-created resources (anyone reads; logged-in users add, and edit or delete their own)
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
  updated_at timestamptz not null default now(),
  constraint resources_tags_allowed check (tags <@ array['AI','Data Structure','DevOps','Cloud','Web Development']::text[])
);
alter table public.resources enable row level security;

drop policy if exists "resources are public" on public.resources;
create policy "resources are public" on public.resources for select using (true);

drop policy if exists "users add own resources" on public.resources;
create policy "users add own resources" on public.resources for insert to authenticated
  with check (
    auth.uid() = author_id
    and author_username = (select p.username from public.profiles p where p.id = auth.uid())
  );

drop policy if exists "users edit own resources" on public.resources;
create policy "users edit own resources" on public.resources for update to authenticated
  using (auth.uid() = author_id) with check (auth.uid() = author_id);

drop policy if exists "users delete own resources" on public.resources;
create policy "users delete own resources" on public.resources for delete to authenticated
  using (auth.uid() = author_id);

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public
as $$ begin new.updated_at := now(); return new; end; $$;

drop trigger if exists resources_touch on public.resources;
create trigger resources_touch before update on public.resources
  for each row execute function public.touch_updated_at();
