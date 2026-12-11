-- Phase 7: saved game reviews. The browser analyses a finished game with Stockfish and saves the result, so
-- reopening a review is instant. Each player keeps their own copy (a review is only advice, so the analysis is
-- trusted as the player's own; nobody else can read or change it).
create table public.game_reviews (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  analysis_data jsonb not null check (jsonb_typeof(analysis_data) = 'array' and octet_length(analysis_data::text) < 300000),
  white_accuracy numeric(4, 1) check (white_accuracy between 0 and 100),
  black_accuracy numeric(4, 1) check (black_accuracy between 0 and 100),
  completed_at timestamptz not null default now(),
  unique (game_id, user_id)
);

alter table public.game_reviews enable row level security;
revoke all on public.game_reviews from anon, authenticated;
grant select, insert, update, delete on public.game_reviews to authenticated;

-- Only your own reviews, and only of finished games you played in.
create policy "Players read their reviews" on public.game_reviews for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Players save reviews of their finished games" on public.game_reviews for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.games g
      where g.id = game_id and g.status = 'completed' and (select auth.uid()) in (g.white_id, g.black_id)
    )
  );
create policy "Players replace their reviews" on public.game_reviews for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Players delete their reviews" on public.game_reviews for delete to authenticated
  using ((select auth.uid()) = user_id);
