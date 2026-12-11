-- Phase 6: online play between accounts. Games, ratings, matchmaking, challenges, friends, presence, notifications.
-- Games, the queue and challenges are written only by the "online" Edge Function, through its own database
-- connection. Friends, blocks and presence change only through the security-definer functions at the end.
-- Players can read their own games, rating history, challenges and notifications; nothing else.

-- New players start at 100. Accounts that haven't played yet move to the new start.
alter table public.profiles alter column rating set default 100;
update public.profiles set rating = 100 where games_played = 0;

create table public.games (
  id uuid primary key default gen_random_uuid(),
  white_id uuid not null references public.profiles (id) on delete cascade,
  black_id uuid not null references public.profiles (id) on delete cascade,
  rated boolean not null,
  status text not null default 'ready' check (status in ('ready', 'active', 'completed', 'aborted')),
  initial_ms integer not null check (initial_ms between 30000 and 10800000),
  increment_ms integer not null check (increment_ms between 0 and 60000),
  current_fen text not null,
  pgn text not null default '',
  move_count integer not null default 0 check (move_count >= 0),
  white_clock_ms integer not null check (white_clock_ms >= 0),
  black_clock_ms integer not null check (black_clock_ms >= 0),
  turn_started_at timestamptz,
  draw_offer text check (draw_offer in ('w', 'b')),
  draw_declined_by text check (draw_declined_by in ('w', 'b')),
  result text check (result in ('1-0', '0-1', '1/2-1/2')),
  end_reason text,
  -- Ratings when the game started, and after it (rated games only).
  white_rating integer not null,
  black_rating integer not null,
  white_rating_after integer,
  black_rating_after integer,
  version integer not null default 1,
  -- Deadline for the first moves: a game nobody starts is aborted, unrated.
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (white_id <> black_id),
  check ((result is null) = (status <> 'completed'))
);
create index games_white_idx on public.games (white_id, created_at desc);
create index games_black_idx on public.games (black_id, created_at desc);
create index games_open_idx on public.games (status) where status in ('ready', 'active');

-- Previous rating, new rating, game and time for every rated game. One row per player per game,
-- so a game can never be rated twice.
create table public.rating_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  game_id uuid not null references public.games (id) on delete cascade,
  rating_before double precision not null,
  rating_after double precision not null,
  created_at timestamptz not null default now(),
  unique (user_id, game_id)
);

-- Players looking for a game. Rows vanish when matched, cancelled or not refreshed for a minute.
create table public.match_queue (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  initial_ms integer not null,
  increment_ms integer not null,
  rated boolean not null,
  rating double precision not null,
  joined_at timestamptz not null,
  seen_at timestamptz not null
);

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  initial_ms integer not null check (initial_ms between 30000 and 10800000),
  increment_ms integer not null check (increment_ms between 0 and 60000),
  rated boolean not null,
  -- The challenger's color.
  color text not null check (color in ('w', 'b', 'random')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  game_id uuid references public.games (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (from_id <> to_id)
);
create unique index challenges_one_pending_idx on public.challenges (from_id, to_id) where status = 'pending';
create index challenges_to_idx on public.challenges (to_id) where status = 'pending';

-- One row per pair of players, made by whoever asked. 'pending' until the other accepts.
create table public.friendships (
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
create unique index friendships_pair_idx on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_addressee_idx on public.friendships (addressee_id);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

-- Last sign of life from an open ChessWorks tab. Only friends see the resulting online/offline.
create table public.presence (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  seen_at timestamptz not null
);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('friend_request', 'friend_accepted', 'challenge', 'challenge_accepted', 'challenge_declined')),
  -- Who did it; their username comes from the public profile.
  actor_id uuid references public.profiles (id) on delete cascade,
  challenge_id uuid references public.challenges (id) on delete cascade,
  game_id uuid references public.games (id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- Access: RLS on everywhere, and the API roles get only what is granted here.
alter table public.games enable row level security;
alter table public.rating_history enable row level security;
alter table public.match_queue enable row level security;
alter table public.challenges enable row level security;
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
alter table public.presence enable row level security;
alter table public.notifications enable row level security;
revoke all on public.games, public.rating_history, public.match_queue, public.challenges, public.friendships,
  public.blocks, public.presence, public.notifications from anon, authenticated;

grant select on public.games, public.rating_history, public.challenges, public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy "Players read their games" on public.games for select to authenticated
  using ((select auth.uid()) in (white_id, black_id));
create policy "Players read their rating history" on public.rating_history for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Players read their challenges" on public.challenges for select to authenticated
  using ((select auth.uid()) in (from_id, to_id));
create policy "Players read their notifications" on public.notifications for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Players mark their notifications read" on public.notifications for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Live updates for notifications and challenges (Supabase Realtime applies the policies above).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications, public.challenges;
  end if;
end $$;

-- Friends, blocks and presence. Each function acts only for the signed-in player.

create function public.require_player() returns uuid language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  return auth.uid();
end $$;

create function public.blocked_between(a uuid, b uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;

create function public.send_friend_request(target uuid) returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_player();
  existing public.friendships;
begin
  if target = me then raise exception 'That''s you.'; end if;
  if not exists (select 1 from public.profiles where id = target) then raise exception 'Player not found.'; end if;
  if public.blocked_between(me, target) then raise exception 'You can''t add this player.'; end if;
  select * into existing from public.friendships
    where (requester_id = me and addressee_id = target) or (requester_id = target and addressee_id = me);
  if found then
    if existing.status = 'accepted' then raise exception 'You''re already friends.'; end if;
    if existing.requester_id = me then raise exception 'Request already sent.'; end if;
    -- They asked first: asking back accepts.
    update public.friendships set status = 'accepted' where requester_id = target and addressee_id = me;
    insert into public.notifications (user_id, kind, actor_id) values (target, 'friend_accepted', me);
    return 'accepted';
  end if;
  if (select count(*) from public.friendships where requester_id = me and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Too many friend requests. Try again later.';
  end if;
  insert into public.friendships (requester_id, addressee_id) values (me, target);
  insert into public.notifications (user_id, kind, actor_id) values (target, 'friend_request', me);
  return 'sent';
end $$;

create function public.respond_friend_request(requester uuid, accept boolean) returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_player();
begin
  if accept then
    update public.friendships set status = 'accepted' where requester_id = requester and addressee_id = me and status = 'pending';
  else
    delete from public.friendships where requester_id = requester and addressee_id = me and status = 'pending';
  end if;
  if not found then raise exception 'That request is no longer there.'; end if;
  delete from public.notifications where user_id = me and kind = 'friend_request' and actor_id = requester;
  if accept then insert into public.notifications (user_id, kind, actor_id) values (requester, 'friend_accepted', me); end if;
end $$;

-- Removes a friend, or cancels a request either way.
create function public.remove_friend(other uuid) returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_player();
begin
  delete from public.friendships where (requester_id = me and addressee_id = other) or (requester_id = other and addressee_id = me);
  update public.challenges set status = 'cancelled'
    where status = 'pending' and ((from_id = me and to_id = other) or (from_id = other and to_id = me));
end $$;

create function public.block_player(other uuid) returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_player();
begin
  if other = me then raise exception 'That''s you.'; end if;
  if not exists (select 1 from public.profiles where id = other) then raise exception 'Player not found.'; end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, other) on conflict do nothing;
  perform public.remove_friend(other);
  delete from public.notifications where user_id = me and actor_id = other;
end $$;

create function public.unblock_player(other uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.blocks where blocker_id = public.require_player() and blocked_id = other;
end $$;

-- Everyone you have a connection with: friends (with online status), requests both ways, and players you blocked.
create function public.friends_overview()
returns table (id uuid, username text, avatar_url text, rating double precision, rating_deviation double precision, relation text, online boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select public.require_player() as id),
  links as (
    select case when f.requester_id = me.id then f.addressee_id else f.requester_id end as other,
      case when f.status = 'accepted' then 'friend' when f.requester_id = me.id then 'outgoing' else 'incoming' end as relation
    from public.friendships f, me where me.id in (f.requester_id, f.addressee_id)
    union all
    select b.blocked_id, 'blocked' from public.blocks b, me where b.blocker_id = me.id
  )
  select p.id, p.username, p.avatar_url, p.rating, p.rating_deviation, l.relation,
    l.relation = 'friend' and coalesce(s.seen_at > now() - interval '75 seconds', false)
  from links l join public.profiles p on p.id = l.other left join public.presence s on s.user_id = l.other
  order by l.relation, lower(p.username)
$$;

-- Called every 30 seconds by an open ChessWorks tab.
create function public.heartbeat() returns void language sql security definer set search_path = '' as $$
  insert into public.presence (user_id, seen_at) values (public.require_player(), now())
  on conflict (user_id) do update set seen_at = excluded.seen_at
$$;

-- Supabase lets anon and authenticated run new functions by default. Only the player actions stay callable,
-- by signed-in players; the helpers (which could reveal who blocked whom) by nobody.
do $$
declare
  helpers text := 'public.require_player(), public.blocked_between(uuid, uuid)';
  actions text := 'public.send_friend_request(uuid), public.respond_friend_request(uuid, boolean), public.remove_friend(uuid),
    public.block_player(uuid), public.unblock_player(uuid), public.friends_overview(), public.heartbeat()';
begin
  execute format('revoke execute on function %s, %s from public', helpers, actions);
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute format('revoke execute on function %s, %s from anon, authenticated', helpers, actions);
  end if;
  execute format('grant execute on function %s to authenticated', actions);
end $$;
