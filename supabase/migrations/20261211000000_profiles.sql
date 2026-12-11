-- Registered accounts (Phase 5). Supabase Auth owns emails and passwords (auth.users);
-- this table holds only public profile data, so reading it can never reveal an email.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null
    check (username ~ '^[A-Za-z0-9_-]{3,20}$')
    check (lower(username) !~ '^(guest|admin|chessworks|moderator|mod_|staff)'),
  -- Built-in avatars only ("avatar:<kind>-<name>", e.g. avatar:portrait-a): no uploads, so no images to moderate.
  avatar_url text check (avatar_url ~ '^avatar:[a-z]+-[a-z]+$'),
  rating double precision not null default 1200,
  rating_deviation double precision not null default 350,
  rating_volatility double precision not null default 0.06,
  games_played integer not null default 0 check (games_played >= 0),
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  draws integer not null default 0 check (draws >= 0),
  created_at timestamptz not null default now()
);

create unique index profiles_username_lower_idx on public.profiles (lower(username));
create index profiles_rating_idx on public.profiles (rating desc);

alter table public.profiles enable row level security;

create policy "Profiles are public" on public.profiles for select using (true);
create policy "Players edit their own profile" on public.profiles for update
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Rating and stats are written only by server code. Players may change just their avatar.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (avatar_url) on public.profiles to authenticated;

-- Every new sign-up gets a profile, from the username (and optional avatar) given at sign-up.
-- A bad or taken username makes the sign-up itself fail, so no account is left without a profile.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username, avatar_url)
  values (new.id, new.raw_user_meta_data ->> 'username', nullif(new.raw_user_meta_data ->> 'avatar', ''));
  return new;
end $$;

revoke all on function public.handle_new_user() from public;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Sign-up form check. Profiles are public anyway; this just compares case-insensitively.
create function public.username_available(name text) returns boolean
language sql stable set search_path = '' as $$
  select not exists (select 1 from public.profiles where lower(username) = lower(name))
$$;

grant execute on function public.username_available(text) to anon, authenticated;
