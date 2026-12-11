# ChessWorks

A browser chess platform for a school community: play bots and friends as a guest, or make an account for ratings,
matchmaking and friends.

**Status: Phase 8 (finalization): MVP complete.** Guests can play a friend on another device with a private room code
(`/play/friend`), Stockfish bots (`/bots`), and two-player games on one device (`/play/local`), with full rules,
clocks, draws, resignation, move history and PGN/FEN export. Players can also make an account (`/signup`): username,
password and an optional built-in avatar (no email), with login, persistent sessions, logout, password change and a
profile showing rating and stats. Signed-in players get matchmaking (`/play/online`), rated or casual games with
one Glicko-2 rating starting at 100, friends with requests, blocking, online status and challenges (`/friends`),
notifications and saved game history (`/history`). Every finished game can be reviewed with Stockfish (`/review`, or
any PGN), and account players' reviews of online games are saved. Tournaments and leaderboards are still "Coming soon".
Friend rooms and accounts need a Supabase project (see below); friend rooms also run on the local server
(`npm run dev:rooms`).

## Stack

React 19, TypeScript, Vite, Tailwind CSS 4, React Router 7, chess.js, Stockfish 19 (WASM, Web Worker),
Supabase (client only so far), Vitest.
Frontend deploys to GitHub Pages; all online features will run on Supabase.

## Setup

```sh
npm install
cp .env.example .env.local   # fill in Supabase values (optional for now)
npm run dev                  # http://localhost:5173 (copies the engine into public/engine first)
npm run dev:rooms            # same, plus a local friend-rooms server (no Supabase needed; in memory)
npm test                     # unit + routing tests
npm run build                # type-check + production build into dist/
```

### Environment variables

| Name | Needed for | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Online features (Phase 4+) | Project Settings > API |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Online features (Phase 4+) | Publishable or legacy anon key. Browser-safe; RLS enforces access. |
| `VITE_BASE_PATH` | GitHub Pages | `/<repo-name>/` for a project site, `/` for a custom domain |
| `VITE_GUEST_ROOMS_URL` | Optional | Overrides the friend-rooms endpoint. `.env.rooms` sets it for `npm run dev:rooms`. |

Never put a Supabase service-role key in any `VITE_*` variable or frontend file. Without Supabase values the site
still runs; Settings shows "Online services: Not configured".

### Supabase (friend rooms, accounts, online play)

You need a Supabase project. The [Supabase CLI](https://supabase.com/docs/guides/cli) is a dev dependency, so
`npx supabase` works after `npm install`. Docker is not needed for these steps.

```sh
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push --remote                          # creates guest_sessions, guest_rooms, rate_limits
npx supabase functions deploy guest-rooms --use-api    # bundled by Supabase; verify_jwt is off in config.toml
npx supabase functions deploy online --use-api
```

Without the CLI, use the dashboard instead:

1. SQL Editor: run the files in `supabase/migrations/` in order.
2. Run `node scripts/bundle-guest-rooms.mjs --minify` to make `node_modules/.tmp/guest-rooms.bundle.ts`, a
   one-line file the editor won't re-indent. Then go to Edge Functions > Deploy a new function > Via Editor,
   replace `index.ts` with that file, name it `guest-rooms`, and deploy.
3. In the function's Settings, turn off "Verify JWT with legacy secret". Guests have no JWT; the function
   checks its own guest tokens.
4. Do the same for the `online` function: `node scripts/bundle-guest-rooms.mjs online --minify`, deploy the file
   as a function named `online`, and turn off "Verify JWT with legacy secret" there too. It checks each player's
   access token with Supabase Auth itself, which works with both legacy and new JWT signing keys.

**Accounts** (Authentication in the dashboard):

- Sign In / Providers: turn **off** "Confirm email". Accounts have no email (school inboxes can be monitored or
  blocked), so there is nothing to confirm. Behind the scenes each username signs in to Supabase Auth with a
  placeholder address, `<username>@players.chessworks.invalid`, on a reserved domain that can never receive mail,
  so Supabase never sends anything and no SMTP setup is needed. A forgotten password can't be reset; the sign-up and
  login pages say so. Accounts made earlier with a real email still log in by typing that email.
- Rate Limits: Supabase limits sign-ups and sign-ins per IP address. A whole school shares one address, so raise
  those limits before a class signs up at once.
- Set the minimum password length to 8 (Authentication > Sign In / Providers > Email) to match the sign-up form.

Then set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local` (and in the build for GitHub
Pages). The function gets `SUPABASE_DB_URL`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from Supabase
automatically; those never reach the browser. Optional function secrets (`npx supabase secrets set NAME=value`):

- `ALLOWED_ORIGIN`: your site's origin, e.g. `https://you.github.io`, to restrict browser calls (default `*`).
- `RATE_LIMIT_SALT`: any random string, used when hashing IP addresses for rate limits (defaults to the
  service key).

### GitHub Pages

`.github/workflows/deploy.yml` lints, tests, builds and publishes the site on every push to `main`. One-time setup:

1. Create a GitHub repository (public, for free Pages) and push this folder to its `main` branch.
2. Settings > Pages > Build and deployment > Source: **GitHub Actions**.
3. Settings > Secrets and variables > Actions > **Variables**: add `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_PUBLISHABLE_KEY`. Both are public browser values. Never put a secret or service-role key there;
   the site refuses one anyway (see Security).
4. Push, or run the workflow by hand (Actions > Deploy to GitHub Pages > Run workflow). The site appears at
   `https://<user>.github.io/<repo>/`; the workflow sets the base path from the repo name.
5. Lock the Edge Functions to that site: `npx supabase secrets set ALLOWED_ORIGIN=https://<user>.github.io`
   (or Edge Functions > Secrets in the dashboard).

`npm run build` copies `dist/index.html` to `dist/404.html`, so deep links like `/<repo>/review` load the app
instead of a GitHub 404. To try a Pages build locally: `VITE_BASE_PATH=/chessworks/ npm run build`, then
`VITE_BASE_PATH=/chessworks/ npm run preview` and open `/chessworks/`. (In Git Bash on Windows, prefix both with
`MSYS_NO_PATHCONV=1` so the path isn't rewritten.)

## Security

- **Secrets stay on the server.** The browser only gets `VITE_SUPABASE_URL` and the publishable (anon) key.
  `services/supabase/client.ts` refuses `sb_secret_` keys and any legacy JWT whose role isn't `anon`, so a
  mistakenly configured secret never reaches a request. The service-role key is used only inside Edge Functions.
- **Row Level Security** is on for every table, and the API roles get only explicit grants. Players read and change
  only their own rows; moves, results and ratings are written only by the Edge Functions, which validate every
  move with chess.js, accept only known actions and UUIDs, use parameterised SQL and return generic errors.
  `supabase/tests/` runs the real migrations on PGlite and checks these rules as anon and signed-in users.
- **Content-Security-Policy** (production builds, as a meta tag because Pages can't send headers): only the
  site's own scripts run, Stockfish's WebAssembly may compile, and network requests go only to the site and
  `*.supabase.co`.
- **Privacy:** accounts are a username and password, no email; guests get a random name and nothing is uploaded
  for bot or local games. Rate-limit keys store hashed IP addresses only.
- `npm audit --omit=dev` reported no known vulnerabilities at the time of the Phase 8 review.
- Not covered: Pages can't set `frame-ancestors` or other headers, and the Edge Functions allow any origin until
  `ALLOWED_ORIGIN` is set.

## Error handling

Each page sits in an error boundary, so a crash shows a "Reload" message instead of a blank page. An offline
notice appears when the device loses its connection (bots and local games keep working). Online games reconnect
on their own and say so; engine, network and database failures show a plain message, and a failed review save
only means the game is analysed again next time.

## Structure

```
src/
  components/ui/          design system: styles.ts (button/card recipes), Icon, Logo, Badge, PageHeader, ComingSoon,
                          Field (labelled input), Avatar
  components/navigation/  AppShell (sidebar + mobile drawer), Sidebar, navItems
  components/chessboard/  Chessboard (click + drag, legal dots, highlights, promotion, animation), Piece (piece art)
  components/game/        GameView (whole game screen), PlayerBar (clock), MoveList, TimeControlPicker, ColorChoice
  components/play/        PlayModeCards (shared by Home and Play)
  components/account/     AvatarPicker
  components/bots/        BotAvatar
  features/chess/         LocalGame (game engine); rules, clock, timeControls re-export supabase/functions/_shared/chess
  features/multiplayer/   RoomGame (a friend-room game as one player sees it; the server is the authority)
  features/account/       profile.ts: Profile type, username rules, built-in avatars
  features/bots/          bots (levels + roster), personality (move choice), BotController (plays one side)
  pages/                  home, play, bots, friend, game/LocalGamePage, profile, settings, account (sign up, log in,
                          forgot/reset password); others use <ComingSoon>
  services/               stockfish/ (UCI client + worker), multiplayer/guestRooms (API client + live updates),
                          supabase/client.ts, sound.ts (move/capture clips + Web Audio)
  stores/                 guestIdentity, settings (both localStorage), auth (session + own profile)
  test/                   setup, roomsBackend (the real rooms server on PGlite), fakeSupabase (in-memory auth)
supabase/
  migrations/             SQL: guest_sessions, guest_rooms, rate_limits (RLS on, no public access);
                          profiles (public read, own avatar only, created by a trigger at sign-up);
                          online play: games, rating_history, match_queue, challenges, friendships, blocks,
                          presence, notifications, and the friend/presence functions
  tests/                  profiles and social tests: the security rules, checked as Supabase's browser roles
  functions/_shared/      code used by both the server and the browser: chess rules, clock, time controls,
                          guest names, room types and code format
  functions/_shared/play.ts  server-side moves, clocks, draws, resignation and timeouts, used by both functions
  functions/_shared/glicko2.ts  the rating system
  functions/guest-rooms/  handler.ts (all room logic, runtime-neutral) + index.ts (Deno/Supabase entry)
  functions/online/       matchmaking, challenges and account games, same layout
scripts/copy-engine.mjs   copies Stockfish from node_modules to public/engine (runs before dev and build)
scripts/guestRoomsDev.ts  runs the rooms handler in Node on PGlite with the real migrations (tests, dev:rooms)
```

The chess rules, clock and time-control modules live in `supabase/functions/_shared/` so the Edge Function can
deploy them (it can't import from `src/`). `src/features/chess/` re-exports them, so there is one copy.

Design tokens (brand greens, ink, board colors) live in `src/index.css` under `@theme`.

## Chess rules

chess.js is the only rules authority: every move goes through it, and `features/chess/rules.ts` maps its answers to
results (checkmate, stalemate, threefold, fifty-move, insufficient material). On top of that:

- **Timeout:** the flagged side loses, unless the opponent has only a king, or king plus one bishop or knight. Then
  it's a draw (the common online rule; stricter FIDE helpmate analysis is not attempted).
- **Clocks** start after White's first move. Each move charges the time used, then adds the increment. Local games
  use the browser's monotonic clock. Friend rooms keep the clock on the server (see below).

## Bots

Stockfish runs in a Web Worker (`public/engine/stockfish-19-lite-single.*`), so the page stays responsive while it
thinks. This is the lite, single-threaded build: about 1.9 MB, and the only build that works on GitHub Pages
(multi-threaded builds need COOP/COEP headers that Pages can't send).

**Difficulty levels** (`features/bots/bots.ts`) set real engine limits. Ratings are rough estimates, not measured Elo.

| Level | Skill Level | Depth | Max time | Random-move chance | ≈ Rating |
| --- | --- | --- | --- | --- | --- |
| Beginner | 0 | 1 | 150 ms | 20% | 400 |
| Casual | 3 | 2 | 250 ms | 8% | 800 |
| Intermediate | 6 | 4 | 400 ms | 2% | 1200 |
| Advanced | 10 | 7 | 600 ms | 0 | 1600 |
| Expert | 14 | 10 | 900 ms | 0 | 2000 |
| Master | 18 | 14 | 1.3 s | 0 | 2400 |
| Grandmaster | 20 | 20 | 2 s | 0 | 2800 |

Thinking time also shrinks when the bot's clock is low.

**Personalities** (`features/bots/personality.ts`) change which move is played. Stockfish returns up to 5
candidate moves with scores (MultiPV). The bot only considers candidates within its level's tolerance of
Stockfish's own choice, then adds a personality bonus:

- aggressive: checks, captures, approaching and attacking the enemy king; avoids trades, especially queens
- defensive: castling, trades, not pushing pawns in front of its king, not leaving pieces hanging
- positional: development (first 12 moves), central squares, castling, rooks on open files; avoids doubled
  or isolated pawns
- tactical: forks (attacking two or more valuable pieces), checks, captures
- beginner: grabs material and gives checks
- balanced: plays Stockfish's move unchanged

A forced mate is never swapped for style. Bots accept a draw offer when clearly worse (-1.5), or roughly level
after move 20.

**Licence:** Stockfish is GPLv3. Its licence is copied to `engine/COPYING.txt`, and the Bots page links to it and
to the source. The engine runs as a separate program that talks to the site only through UCI text messages.

## Game review

After any game, **Review game** replays it with Stockfish (depth 12, MultiPV 2, in the engine's Web Worker). The
review page (`/review`) also takes a pasted PGN, and `/review/:gameId` opens an online game from Game History.

- **Grades** (`features/review/classify.ts`) come from the drop in the mover's winning chances against the engine's
  best move (Lichess's curve, `winChance`), plus material checks along the engine lines:
  - blunder: loses 2+ points of material for nothing, allows a forced mate, or drops 30%+ winning chances
  - miss: skips a mate in 3 or less, or a free 3+ points of material
  - mistake: drops 8%+ winning chances
  - best: the engine's move, or within 0.5%
  - brilliant: a best move that gives up 2+ points of material on purpose, is the only winning move (the second
    line is 20%+ worse) and leaves you winning (+2). Most sacrifices are not brilliant.
  - great: within 2.5%; good: everything else
- **Accuracy** per move is Lichess's formula, `103.17 × e^(−4.354 × loss) − 3.17`, and a player's accuracy is the
  average over their moves.
- Also shown: an evaluation bar and graph (click it to jump), the best move as an arrow, the engine's best two
  lines before each move, and the opening's name (`features/review/openings.ts`: about 50 common lines by move
  order, so transposed openings may go unnamed).
- **Saved reviews:** for online games, a finished review is saved to `game_reviews` (one row per player per game;
  RLS lets players save, read and replace only their own, and only for finished games they played), so it opens
  instantly next time. Guest and bot games are reviewed in the browser and never uploaded.

## Pieces and sounds

The ChessWorks piece set is original SVG artwork in `Piece.tsx`. The Classic set uses Unicode chess glyphs from the
system font. Move and capture sounds are the owner-supplied clips in `public/sounds/`; check and game-end sounds are synthesized with Web Audio.

## Friend rooms

One Edge Function, `guest-rooms`, handles everything: `create`, `join`, `state`, `move`, `resign`, `offer-draw`,
`accept-draw`, `decline-draw` and `cancel`. One function instead of several keeps deployment and shared code
simple.

- **Guests:** the first create or join makes a guest session. The browser keeps a random 256-bit token in
  sessionStorage, so each tab is its own guest and a reload keeps your seat. The server stores only its SHA-256
  hash. No email, password or real name.
- **Room codes** are made on the server: 8 characters from 31 unambiguous letters and digits (about 8.5 × 10¹¹
  codes). Only a hash is stored. The code is shown once to the host, who can copy it, copy an invite link or
  share it.
- **Joining** is one atomic update: it only succeeds if the room is still waiting, unexpired, empty and not your
  own. Anyone else gets "already has two players". A player who already joined can rejoin.
- **Moves:** every move is checked by chess.js on the server, along with whose turn it is and the move number
  the client saw. A duplicate or stale submission is refused. Every write also checks a version number, so two
  changes can't overwrite each other.
- **Clocks** are authoritative on the server: the time used is charged when the move arrives, plus the
  increment. If a player disconnects, their clock keeps running. Whoever checks next (a poll or a move) ends the
  game on time, and the disconnected player sees the result when they reconnect.
- **Live updates:** after each change, the function broadcasts the new state on the Realtime channel
  `guest-room:<room id>`. Browsers also poll every 10 s (3 s if Realtime isn't connected, 1 s with the local
  server) and when the tab regains focus or the network comes back. The broadcast holds only public game state:
  names, moves and clocks, never tokens.
- **Lifecycle:** waiting → ready (both joined) → active (after White's first move) → completed, or expired. A
  room waits 30 minutes for a friend, and a ready game is cancelled if White doesn't move within 10 minutes.
- **Rate limits** (fixed windows, in Postgres):
  - room creation: 20 per guest session per hour
  - join attempts: 30 per session per 10 minutes
  - new guest sessions: 300 per IP address per hour

  The per-IP limits are generous because a whole school often shares one IP. IP addresses are stored only as
  salted hashes.
- **Access:** RLS is enabled on all three tables with no policies, and API-role grants are revoked. Only the
  function, through its own database connection, can read or write them.

Not in this phase: rematch in friend rooms (start a new room instead), a warning that your opponent has
disconnected, and registered players in rooms (Phase 5+).

## Guest data

Bot games and on-device games stay in this browser. The display name (`chessworks.guestName`) and board settings
(`chessworks.settings`) are in localStorage. Those games are kept in memory only and are gone when you leave the
page.

Friend rooms send the server only what a game needs: your display name, the time control, your moves and the
outcome. Guest games are never added to profiles, ratings or leaderboards.

**Retention policy:**
- Guest sessions expire after 7 days.
- A room is deleted 24 hours after it expires or its game ends.
- Rate-limit counters are deleted after a day.

Cleanup runs whenever a room is created. If the site is quiet, data can stay a little longer, until the next
room creation.

## Accounts

Supabase Auth stores passwords (and the placeholder addresses above); ChessWorks never sees a password. `public.profiles` holds only public
data: username, avatar, rating (Glicko-2: 100, deviation 350, volatility 0.06 to start), games, wins, losses and
draws. Anyone can read profiles, which have no email column, so a profile query can't leak an email.

- Usernames: 3 to 20 letters, numbers, `-` or `_`, unique ignoring case. Names starting with guest, admin,
  chessworks, moderator, mod_ or staff are reserved so nobody can pose as a guest or as staff.
- Avatars are 50 built-in pictures (portraits and chess pieces). There are no photo uploads, so there are no images
  to moderate.
- Players can change only their own avatar. The database refuses changes to ratings, stats, usernames and other
  players' rows (column grants plus RLS); later phases update stats from server code.
- A trigger creates the profile at sign-up. If the username is invalid or was just taken, the sign-up itself fails,
  so no account is ever left without a profile.
- Sessions stay in localStorage and refresh automatically until the player logs out. The log-in page reminds
  players on shared computers to log out.
- Deleting a user in the Supabase dashboard (Authentication > Users) deletes their profile too.

## Online play

The `online` Edge Function does everything that decides a game or a rating; the browser only asks.

- **Matchmaking** (`seek`, polled every 2.5 s while waiting): pairs two players who chose the same time control and
  rated/casual, aren't blocked either way and aren't in a game. The rating gap allowed starts at 200 and widens by 20
  a second. Pairing runs under a database lock, so nobody can end up in two games. Leaving the search leaves the queue;
  a player who stops checking in for 10 s isn't matched.
- **Games** use the same rules code as friend rooms (`_shared/play.ts`): every move is checked with chess.js, clocks
  are kept by the server, and timeouts are settled when anyone asks. One game at a time per player.
- **Abort**: before both players have moved, either can abort; a side that doesn't make its first move within 90 s
  aborts the game automatically. Aborted games have no result and change nothing.
- **Ratings**: one Glicko-2 rating for all rated games, starting at 100 and never going below 100. The game, both
  profiles and both rating-history rows (previous rating, new rating, game, time) are written in one SQL statement,
  and history allows one row per player per game, so a game can't be rated twice. Casual games count in stats only.
  Bot, guest, casual and aborted games never change a rating.
- **Friends** (database functions, as the signed-in player): requests (asking back accepts), accept, decline,
  remove, block (ends the friendship, cancels challenges, blocks requests, challenges and matchmaking both ways;
  the blocked player isn't told) and unblock. Search finds players by the start of their username.
- **Online status**: an open tab checks in every 30 s; friends (and only friends) see you online for 75 s after.
- **Challenges** go to friends only, with time control, rated or casual, and color. They expire after 10 minutes.
  Accepting starts the game and the challenger's tab opens it.
- **Notifications** (friend requests and answers, challenges and answers) arrive over Supabase Realtime, which
  applies the same row-level security, with a 30 s refresh as a fallback. Kept for 30 days.
- **History**: `/history` lists your last 50 finished or aborted games with opponent, ratings, result, rating change,
  time control and date; each opens the game to replay.

Players can read only their own games, rating history, challenges and notifications. Friendships, blocks,
presence and the queue aren't readable from the browser at all.

## Roadmap

1. Foundation (done)
2. Chess gameplay: chess.js, playable board, clocks, controls (done)
3. Stockfish bots in a Web Worker (done)
4. Guest friend rooms over Supabase (done)
5. Registered accounts (done)
6. Matchmaking, friends, Glicko-2 ratings (done)
7. Game review and analysis (done)
8. Hardening and deployment (done)

Tournaments stay "coming soon" until a later release.
