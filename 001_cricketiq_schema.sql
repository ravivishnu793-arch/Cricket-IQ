-- =====================================================================
-- CricketIQ — Supabase migration 001
-- Run in the Supabase SQL editor, or save as supabase/migrations/001_*.sql
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- helpers ----------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- Cricket base-6 overs math: 4.2 overs = 26 balls
create or replace function public.overs_to_balls(overs numeric) returns integer
language sql immutable as $$
  select (floor(overs) * 6 + round((overs - floor(overs)) * 10))::int
$$;

create or replace function public.balls_to_overs(balls int) returns numeric
language sql immutable as $$
  select (balls / 6) + (balls % 6) / 10.0
$$;

-- ---------- core tables ----------
create table public.players (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  role text not null check (role in ('Batsman','Bowler','All-Rounder','Wicketkeeper')),
  is_captain boolean not null default false,
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_players_upd before update on public.players
  for each row execute function public.set_updated_at();

create table public.batting_stats (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null unique references public.players(id) on delete cascade,
  matches_played int not null default 0,
  innings int not null default 0,
  runs_scored int not null default 0,
  highest_score int not null default 0,
  centuries int not null default 0,
  half_centuries int not null default 0,
  fours int not null default 0,
  sixes int not null default 0,
  balls_faced int not null default 0,
  strike_rate numeric(6,2) not null default 0,
  batting_average numeric(6,2),            -- null = no dismissals (UI shows runs / "N/A")
  not_outs int not null default 0
);

create table public.bowling_stats (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null unique references public.players(id) on delete cascade,
  overs_bowled numeric(6,1) not null default 0,   -- cricket notation: 10.4 = 10 overs + 4 balls
  wickets int not null default 0,
  runs_conceded int not null default 0,
  maidens int not null default 0,
  economy_rate numeric(6,2),
  bowling_average numeric(6,2),
  five_wicket_hauls int not null default 0
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  short_name text,
  logo_url text,
  matches_played int not null default 0,
  matches_won int not null default 0,
  matches_lost int not null default 0,
  win_percentage numeric(5,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_teams_upd before update on public.teams
  for each row execute function public.set_updated_at();

create table public.team_players (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  is_captain boolean not null default false,
  unique (team_id, player_id)
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  match_date date not null,
  team1_id uuid not null references public.teams(id),
  team2_id uuid not null references public.teams(id),
  winner_team_id uuid references public.teams(id),
  venue text,
  status text not null default 'upcoming' check (status in ('upcoming','live','completed')),
  created_at timestamptz not null default now(),
  check (team1_id <> team2_id)
);

create table public.match_batting (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  player_id uuid not null references public.players(id),
  team_id uuid not null references public.teams(id),
  runs int not null default 0,
  balls int not null default 0,
  fours int not null default 0,
  sixes int not null default 0,
  is_out boolean not null default true,
  strike_rate numeric(6,2) not null default 0,
  unique (match_id, player_id)
);

create table public.match_bowling (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  player_id uuid not null references public.players(id),
  team_id uuid not null references public.teams(id),
  overs numeric(4,1) not null default 0,
  maidens int not null default 0,
  runs int not null default 0,
  wickets int not null default 0,
  economy numeric(6,2),
  unique (match_id, player_id),
  check ((overs - floor(overs)) * 10 <= 5.0001)   -- .6+ is not valid cricket notation
);

create table public.match_fielding (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  player_id uuid not null references public.players(id),
  catches int not null default 0,
  stumpings int not null default 0,
  run_outs int not null default 0,
  unique (match_id, player_id)
);

create table public.player_aliases (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  alias text not null
);
create unique index player_aliases_alias_uq on public.player_aliases (lower(alias));

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  announcement_date date not null default current_date,
  created_at timestamptz not null default now()
);

-- ---------- auth-linked tables ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','user')),
  unique (user_id, role)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  message text,
  type text not null check (type in ('announcement','stat_update')),
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, read, created_at desc);

create table public.ocr_imports (
  id uuid primary key default gen_random_uuid(),
  file_url text,
  status text not null default 'pending' check (status in ('pending','extracted','imported','failed')),
  extracted_data jsonb,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- ---------- role check (security definer avoids RLS recursion) ----------
create or replace function public.has_role(user_id uuid, check_role text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles ur where ur.user_id = has_role.user_id and ur.role = check_role)
$$;

-- ---------- sign-up trigger: profile + default 'user' role ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- announcement -> notification fan-out ----------
create or replace function public.notify_announcement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, title, message, type)
  select id, new.title, new.description, 'announcement' from public.profiles;
  return new;
end $$;
create trigger trg_announcement_notify after insert on public.announcements
  for each row execute function public.notify_announcement();

-- ---------- resolve a player by id, exact name, or alias ----------
create or replace function public.resolve_player(p_id text, p_name text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare pid uuid;
begin
  if p_id is not null then
    select id into pid from players where id = p_id::uuid;
    if pid is not null then return pid; end if;
  end if;
  if p_name is not null then
    select id into pid from players where lower(name) = lower(trim(p_name));
    if pid is not null then return pid; end if;
    select player_id into pid from player_aliases where lower(alias) = lower(trim(p_name));
    if pid is not null then return pid; end if;
  end if;
  raise exception 'Unmatched player: % (create an alias or map the name first)', coalesce(p_name, p_id);
end $$;

-- ---------- recompute career stats from match rows ----------
create or replace function public.refresh_player_stats(ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into batting_stats (player_id, matches_played, innings, runs_scored, highest_score, centuries,
    half_centuries, fours, sixes, balls_faced, strike_rate, batting_average, not_outs)
  select player_id,
    count(distinct match_id), count(*), sum(runs), max(runs),
    count(*) filter (where runs >= 100),
    count(*) filter (where runs between 50 and 99),
    sum(fours), sum(sixes), sum(balls),
    round(case when sum(balls) > 0 then sum(runs)::numeric / sum(balls) * 100 else 0 end, 2),
    round(case when count(*) filter (where is_out) > 0
               then sum(runs)::numeric / count(*) filter (where is_out) end, 2),
    count(*) filter (where not is_out)
  from match_batting where player_id = any(ids) group by player_id
  on conflict (player_id) do update set
    matches_played = excluded.matches_played, innings = excluded.innings,
    runs_scored = excluded.runs_scored, highest_score = excluded.highest_score,
    centuries = excluded.centuries, half_centuries = excluded.half_centuries,
    fours = excluded.fours, sixes = excluded.sixes, balls_faced = excluded.balls_faced,
    strike_rate = excluded.strike_rate, batting_average = excluded.batting_average,
    not_outs = excluded.not_outs;

  insert into bowling_stats (player_id, overs_bowled, wickets, runs_conceded, maidens,
    economy_rate, bowling_average, five_wicket_hauls)
  select player_id,
    balls_to_overs(sum(overs_to_balls(overs))::int),
    sum(wickets), sum(runs), sum(maidens),
    round(case when sum(overs_to_balls(overs)) > 0
               then sum(runs)::numeric / sum(overs_to_balls(overs)) * 6 end, 2),
    round(case when sum(wickets) > 0 then sum(runs)::numeric / sum(wickets) end, 2),
    count(*) filter (where wickets >= 5)
  from match_bowling where player_id = any(ids) group by player_id
  on conflict (player_id) do update set
    overs_bowled = excluded.overs_bowled, wickets = excluded.wickets,
    runs_conceded = excluded.runs_conceded, maidens = excluded.maidens,
    economy_rate = excluded.economy_rate, bowling_average = excluded.bowling_average,
    five_wicket_hauls = excluded.five_wicket_hauls;
end $$;

-- ---------- recompute team records from completed matches ----------
create or replace function public.refresh_team_stats(ids uuid[]) returns void
language sql security definer set search_path = public as $$
  update teams t set
    matches_played = s.played, matches_won = s.won, matches_lost = s.played - s.won,
    win_percentage = case when s.played > 0 then round(s.won::numeric / s.played * 100, 2) else 0 end
  from (
    select t2.id,
      count(m.id) as played,
      count(m.id) filter (where m.winner_team_id = t2.id) as won
    from teams t2
    left join matches m on m.status = 'completed' and t2.id in (m.team1_id, m.team2_id)
    where t2.id = any(ids) group by t2.id
  ) s where t.id = s.id
$$;

-- ---------- transactional scorecard import ----------
-- Payload:
-- { "match":   {"date":"2026-11-20","team1_id":"..","team2_id":"..","winner_team_id":"..","venue":".."},
--   "batting": [{"player_id"|"name", "team_id", "runs","balls","fours","sixes","is_out"}],
--   "bowling": [{"player_id"|"name", "team_id", "overs","maidens","runs","wickets"}],
--   "fielding":[{"player_id"|"name", "catches","stumpings","run_outs"}] }
create or replace function public.import_scorecard(match_payload jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := match_payload->'match';
  v_match uuid; r jsonb; pid uuid;
  affected uuid[] := '{}';
  v_title text;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Admin role required';
  end if;

  insert into matches (match_date, team1_id, team2_id, winner_team_id, venue, status)
  values ((m->>'date')::date, (m->>'team1_id')::uuid, (m->>'team2_id')::uuid,
          nullif(m->>'winner_team_id','')::uuid, m->>'venue', 'completed')
  returning id into v_match;

  for r in select * from jsonb_array_elements(coalesce(match_payload->'batting', '[]')) loop
    pid := resolve_player(r->>'player_id', r->>'name');
    insert into match_batting (match_id, player_id, team_id, runs, balls, fours, sixes, is_out, strike_rate)
    values (v_match, pid, (r->>'team_id')::uuid,
      coalesce((r->>'runs')::int,0), coalesce((r->>'balls')::int,0),
      coalesce((r->>'fours')::int,0), coalesce((r->>'sixes')::int,0),
      coalesce((r->>'is_out')::boolean, true),
      case when coalesce((r->>'balls')::int,0) > 0
           then round((r->>'runs')::numeric / (r->>'balls')::int * 100, 2) else 0 end);
    affected := affected || pid;
  end loop;

  for r in select * from jsonb_array_elements(coalesce(match_payload->'bowling', '[]')) loop
    pid := resolve_player(r->>'player_id', r->>'name');
    insert into match_bowling (match_id, player_id, team_id, overs, maidens, runs, wickets, economy)
    values (v_match, pid, (r->>'team_id')::uuid,
      (r->>'overs')::numeric, coalesce((r->>'maidens')::int,0),
      coalesce((r->>'runs')::int,0), coalesce((r->>'wickets')::int,0),
      case when overs_to_balls((r->>'overs')::numeric) > 0
           then round((r->>'runs')::numeric / overs_to_balls((r->>'overs')::numeric) * 6, 2) end);
    affected := affected || pid;
  end loop;

  for r in select * from jsonb_array_elements(coalesce(match_payload->'fielding', '[]')) loop
    pid := resolve_player(r->>'player_id', r->>'name');
    insert into match_fielding (match_id, player_id, catches, stumpings, run_outs)
    values (v_match, pid, coalesce((r->>'catches')::int,0),
      coalesce((r->>'stumpings')::int,0), coalesce((r->>'run_outs')::int,0));
  end loop;

  perform refresh_player_stats(affected);
  perform refresh_team_stats(array[(m->>'team1_id')::uuid, (m->>'team2_id')::uuid]);

  v_title := 'Scorecard imported';
  insert into notifications (user_id, title, message, type)
  select id, v_title, 'New match stats are live. Career totals have been updated.', 'stat_update'
  from profiles;

  return v_match;
end $$;
revoke all on function public.import_scorecard(jsonb) from public, anon;
grant execute on function public.import_scorecard(jsonb) to authenticated;

-- ---------- Row Level Security ----------
do $$
declare t text;
begin
  foreach t in array array['players','batting_stats','bowling_stats','teams','team_players','matches',
    'match_batting','match_bowling','match_fielding','player_aliases','announcements',
    'profiles','user_roles','notifications','ocr_imports']
  loop execute format('alter table public.%I enable row level security', t); end loop;
end $$;

-- Public read, admin write: tournament data
do $$
declare t text;
begin
  foreach t in array array['players','batting_stats','bowling_stats','teams','team_players','matches',
    'match_batting','match_bowling','match_fielding','player_aliases','announcements']
  loop
    execute format('create policy "%1$s public read" on public.%1$I for select using (true)', t);
    execute format('create policy "%1$s admin write" on public.%1$I for all to authenticated
      using (public.has_role(auth.uid(), ''admin'')) with check (public.has_role(auth.uid(), ''admin''))', t);
  end loop;
end $$;

-- profiles / roles
create policy "profiles self read" on public.profiles for select to authenticated
  using (id = auth.uid() or public.has_role(auth.uid(), 'admin'));
create policy "roles self read" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
create policy "roles admin write" on public.user_roles for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

-- notifications: each user sees and updates only their own
create policy "notif own read" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "notif own update" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notif own delete" on public.notifications for delete to authenticated using (user_id = auth.uid());

-- OCR imports: admin only
create policy "ocr admin all" on public.ocr_imports for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

-- ---------- Realtime ----------
alter publication supabase_realtime add table public.notifications;

-- ---------- Storage buckets ----------
insert into storage.buckets (id, name, public) values
  ('player-images','player-images', true),
  ('team-logos','team-logos', true),
  ('scorecards','scorecards', false)
on conflict (id) do nothing;

create policy "public images read" on storage.objects for select
  using (bucket_id in ('player-images','team-logos'));
create policy "admin storage write" on storage.objects for all to authenticated
  using (bucket_id in ('player-images','team-logos','scorecards') and public.has_role(auth.uid(), 'admin'))
  with check (bucket_id in ('player-images','team-logos','scorecards') and public.has_role(auth.uid(), 'admin'));

-- ---------- Make yourself admin (run once after signing up) ----------
-- insert into public.user_roles (user_id, role)
-- select id, 'admin' from auth.users where email = 'you@example.com';
