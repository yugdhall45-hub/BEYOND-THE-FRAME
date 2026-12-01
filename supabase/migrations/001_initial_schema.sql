-- BEYOND THE FRAME - PostgreSQL / Supabase Initial Schema
-- Run this migration in your Supabase SQL Editor or via `supabase db push`

create extension if not exists "pgcrypto";

-- 1. Profiles (extends auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (char_length(username) >= 3 and username ~ '^[a-zA-Z0-9_.-]+$'),
  display_name text not null,
  email text,
  bio text default '',
  avatar_url text default '',
  location text default '',
  is_private boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Photographs
create table if not exists public.photographs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 140),
  description text not null default '',
  image_url text not null,
  aspect_ratio text not null default '4/5',
  category text not null check (category in (
    'Nature',
    'Street Photography',
    'Architecture',
    'People',
    'Abstract',
    'Everyday Moments',
    'Shadows & Light',
    'Random Captures'
  )),
  location text default '',
  date_captured date,
  capture_prompt text not null, -- "What made you capture this photograph?"
  personal_meaning text default '', -- "What does this photograph mean to you?"
  meaning_revealed boolean not null default false,
  visibility text not null default 'public' check (visibility in ('public', 'followers', 'private')),
  is_featured boolean not null default false,
  moderation_status text not null default 'approved' check (moderation_status in ('approved', 'flagged', 'hidden')),
  likes_count integer not null default 0,
  interpretations_count integer not null default 0,
  saves_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists photographs_user_id_idx on public.photographs(user_id);
create index if not exists photographs_category_idx on public.photographs(category);
create index if not exists photographs_created_at_idx on public.photographs(created_at desc);

-- 3. Interpretations ("What Do You See In This Picture?")
create table if not exists public.interpretations (
  id uuid primary key default gen_random_uuid(),
  photograph_id uuid not null references public.photographs(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(content) between 3 and 2000),
  emotion text not null default 'Contemplation',
  moderation_status text not null default 'approved' check (moderation_status in ('approved', 'flagged', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists interpretations_photo_idx on public.interpretations(photograph_id, created_at desc);

-- 4. Comments (replies to photographs or specific interpretations)
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  photograph_id uuid not null references public.photographs(id) on delete cascade,
  interpretation_id uuid references public.interpretations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists comments_photo_idx on public.comments(photograph_id, created_at asc);

-- 5. Likes
create table if not exists public.likes (
  id uuid primary key default gen_random_uuid(),
  photograph_id uuid not null references public.photographs(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(photograph_id, user_id)
);

-- 6. Follows
create table if not exists public.follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(follower_id, following_id),
  check (follower_id <> following_id)
);

-- 7. Collections & Saved Items
create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null default 'Saved Moments',
  description text default '',
  is_private boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.collection_items (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections(id) on delete cascade,
  photograph_id uuid not null references public.photographs(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(collection_id, photograph_id)
);

-- 8. Notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('interpretation', 'like', 'comment', 'follow', 'save', 'meaning_revealed')),
  photograph_id uuid references public.photographs(id) on delete cascade,
  interpretation_id uuid references public.interpretations(id) on delete cascade,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_recipient_idx on public.notifications(recipient_id, created_at desc);

-- 9. Content Moderation Reports
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('photograph', 'interpretation', 'comment', 'profile')),
  target_id uuid not null,
  reason text not null,
  details text default '',
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  created_at timestamptz not null default now()
);

-- Enable Row Level Security
alter table public.profiles enable row level security;
alter table public.photographs enable row level security;
alter table public.interpretations enable row level security;
alter table public.comments enable row level security;
alter table public.likes enable row level security;
alter table public.follows enable row level security;
alter table public.collections enable row level security;
alter table public.collection_items enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;

-- RLS Policies
create policy "Public profiles are readable" on public.profiles
  for select using (not is_private or auth.uid() = id);

create policy "Users insert own profile" on public.profiles
  for insert with check (auth.uid() = id);

create policy "Users update own profile" on public.profiles
  for update using (auth.uid() = id);

create policy "Visible photographs are readable" on public.photographs
  for select using (
    moderation_status <> 'hidden' and (
      visibility = 'public'
      or auth.uid() = user_id
      or (visibility = 'followers' and exists (
        select 1 from public.follows f where f.following_id = photographs.user_id and f.follower_id = auth.uid()
      ))
    )
  );

create policy "Users insert own photographs" on public.photographs
  for insert with check (auth.uid() = user_id);

create policy "Users update own photographs" on public.photographs
  for update using (auth.uid() = user_id);

create policy "Users delete own photographs" on public.photographs
  for delete using (auth.uid() = user_id);

create policy "Interpretations readable on visible photos" on public.interpretations
  for select using (moderation_status <> 'hidden');

create policy "Authenticated users create interpretations" on public.interpretations
  for insert with check (auth.uid() = user_id);

create policy "Users update or delete own interpretations" on public.interpretations
  for all using (auth.uid() = user_id);

create policy "Comments are readable" on public.comments for select using (true);
create policy "Authenticated users insert comments" on public.comments for insert with check (auth.uid() = user_id);
create policy "Users delete own comments" on public.comments for delete using (auth.uid() = user_id);

create policy "Likes are readable" on public.likes for select using (true);
create policy "Users toggle own likes" on public.likes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Follows are readable" on public.follows for select using (true);
create policy "Users manage own follows" on public.follows for all using (auth.uid() = follower_id) with check (auth.uid() = follower_id);

create policy "Public or own collections readable" on public.collections
  for select using (not is_private or auth.uid() = user_id);
create policy "Users manage own collections" on public.collections
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Collection items readable for visible collections" on public.collection_items
  for select using (exists (select 1 from public.collections c where c.id = collection_id and (not c.is_private or c.user_id = auth.uid())));
create policy "Users manage own collection items" on public.collection_items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users read own notifications" on public.notifications
  for select using (auth.uid() = recipient_id);
create policy "Users update own notifications" on public.notifications
  for update using (auth.uid() = recipient_id);
create policy "Authenticated users create notifications" on public.notifications
  for insert with check (auth.uid() = actor_id);

create policy "Users create reports" on public.reports
  for insert with check (auth.uid() = reporter_id);
create policy "Users read own reports" on public.reports
  for select using (auth.uid() = reporter_id);

-- Auto-create profile & default collection on user signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  base_username text;
begin
  base_username := coalesce(
    new.raw_user_meta_data ->> 'username',
    regexp_replace(split_part(new.email, '@', 1), '[^a-zA-Z0-9_.-]', '', 'g')
  );
  if char_length(base_username) < 3 then
    base_username := base_username || '_' || substr(new.id::text, 1, 4);
  end if;

  insert into public.profiles (id, username, display_name, email, avatar_url)
  values (
    new.id,
    base_username,
    coalesce(new.raw_user_meta_data ->> 'display_name', base_username),
    new.email,
    coalesce(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (id) do nothing;

  insert into public.collections (user_id, name, description)
  values (new.id, 'Saved Moments', 'Photographs that stayed with me.')
  on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Storage buckets setup (photographs & avatars)
insert into storage.buckets (id, name, public)
values ('photographs', 'photographs', true), ('avatars', 'avatars', true)
on conflict (id) do nothing;

create policy "Public photograph storage read" on storage.objects
  for select using (bucket_id in ('photographs', 'avatars'));

create policy "Authenticated users upload media" on storage.objects
  for insert with check (bucket_id in ('photographs', 'avatars') and auth.role() = 'authenticated');

create policy "Users update own media" on storage.objects
  for update using (bucket_id in ('photographs', 'avatars') and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Users delete own media" on storage.objects
  for delete using (bucket_id in ('photographs', 'avatars') and auth.uid()::text = (storage.foldername(name))[1]);
