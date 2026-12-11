-- Guest friend rooms (Phase 4).
-- Only the guest-rooms Edge Function touches these tables, through its own database connection.
-- RLS is on with no policies, so the public API keys (anon/publishable) can read or change nothing.
-- Retention: rooms are deleted a day after they expire or their game ends; sessions after 7 days.

create table public.guest_sessions (
  id uuid primary key default gen_random_uuid(),
  -- SHA-256 of the random token the browser holds. The raw token is never stored.
  session_token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index guest_sessions_expires_at_idx on public.guest_sessions (expires_at);

create table public.guest_rooms (
  id uuid primary key default gen_random_uuid(),
  -- SHA-256 of the room code. The code itself is shown once to the host and never stored.
  room_code_hash text not null unique,
  host_session_id uuid not null references public.guest_sessions (id) on delete cascade,
  opponent_session_id uuid references public.guest_sessions (id) on delete cascade,
  host_name text not null check (char_length(host_name) between 2 and 20),
  opponent_name text check (char_length(opponent_name) between 2 and 20),
  host_color text not null check (host_color in ('w', 'b')),
  status text not null default 'waiting' check (status in ('waiting', 'ready', 'active', 'completed', 'expired')),
  initial_ms integer not null check (initial_ms between 30000 and 10800000),
  increment_ms integer not null check (increment_ms between 0 and 60000),
  current_fen text not null,
  pgn text not null default '',
  move_count integer not null default 0 check (move_count >= 0),
  white_clock_ms integer not null check (white_clock_ms >= 0),
  black_clock_ms integer not null check (black_clock_ms >= 0),
  -- When the side to move started thinking; null while clocks are stopped.
  turn_started_at timestamptz,
  draw_offer text check (draw_offer in ('w', 'b')),
  draw_declined_by text check (draw_declined_by in ('w', 'b')),
  result text check (result in ('1-0', '0-1', '1/2-1/2')),
  end_reason text,
  -- Bumped on every change: optimistic concurrency, and lets clients ignore stale updates.
  version integer not null default 1,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (opponent_session_id is null or opponent_session_id <> host_session_id),
  check ((result is null) = (status <> 'completed'))
);
create index guest_rooms_expires_at_idx on public.guest_rooms (expires_at);
create index guest_rooms_host_idx on public.guest_rooms (host_session_id);
create index guest_rooms_opponent_idx on public.guest_rooms (opponent_session_id);

-- Fixed-window rate limit counters. Buckets hold hashed identifiers only.
create table public.rate_limits (
  bucket text primary key,
  window_start timestamptz not null,
  hits integer not null
);

alter table public.guest_sessions enable row level security;
alter table public.guest_rooms enable row level security;
alter table public.rate_limits enable row level security;

-- Supabase grants table access to its API roles by default. Remove it too, belt and braces.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.guest_sessions, public.guest_rooms, public.rate_limits from anon, authenticated;
  end if;
end $$;
