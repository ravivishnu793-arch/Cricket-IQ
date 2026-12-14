-- =====================================================================
-- CricketIQ — 008: REPAIR / UPGRADE TO THE LATEST DATABASE VERSION
--
-- Run this one script whenever stats look wrong or the app says the database is out of date.
-- It brings ANY database (after 001-003) to the latest version, in one all-or-nothing step, and is safe to run again.
-- It never lowers a number: starting stats can only grow to match what is already stored.
--
-- Career totals = starting stats (entered by an admin) + recorded matches.
-- Importing a scorecard ADDS to them. Deleting a match removes only that match's part.
-- Scorecards can contain scorecard-only names and new players. Batting order is stored.
-- =====================================================================
begin;

-- ---- columns added over time ----
alter table public.batting_stats add column if not exists thirties int not null default 0;
alter table public.bowling_stats add column if not exists three_wicket_hauls int not null default 0;
alter table public.match_batting add column if not exists dismissal text;
alter table public.match_batting add column if not exists batting_order int;
alter table public.match_batting add column if not exists player_name text;
alter table public.match_bowling add column if not exists player_name text;
alter table public.match_batting alter column player_id drop not null;
alter table public.match_bowling alter column player_id drop not null;
update public.match_batting b set player_name = p.name from public.players p where p.id = b.player_id and b.player_name is null;
update public.match_bowling b set player_name = p.name from public.players p where p.id = b.player_id and b.player_name is null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'match_batting_has_name') then
    alter table public.match_batting add constraint match_batting_has_name check (player_id is not null or player_name is not null); end if;
  if not exists (select 1 from pg_constraint where conname = 'match_bowling_has_name') then
    alter table public.match_bowling add constraint match_bowling_has_name check (player_id is not null or player_name is not null); end if;
  if not exists (select 1 from pg_constraint where conname = 'match_batting_order_range') then
    alter table public.match_batting add constraint match_batting_order_range check (batting_order is null or batting_order between 1 and 20); end if;
end $$;

-- ---- starting stats tables ----
create table if not exists public.batting_baseline (
  player_id uuid primary key references public.players(id) on delete cascade,
  matches_played int not null default 0 check (matches_played >= 0), innings int not null default 0 check (innings >= 0),
  runs_scored int not null default 0 check (runs_scored >= 0), highest_score int not null default 0 check (highest_score >= 0),
  centuries int not null default 0 check (centuries >= 0), half_centuries int not null default 0 check (half_centuries >= 0),
  thirties int not null default 0 check (thirties >= 0), fours int not null default 0 check (fours >= 0), sixes int not null default 0 check (sixes >= 0),
  balls_faced int not null default 0 check (balls_faced >= 0), not_outs int not null default 0 check (not_outs >= 0)
);
create table if not exists public.bowling_baseline (
  player_id uuid primary key references public.players(id) on delete cascade,
  balls_bowled int not null default 0 check (balls_bowled >= 0), wickets int not null default 0 check (wickets >= 0),
  runs_conceded int not null default 0 check (runs_conceded >= 0), maidens int not null default 0 check (maidens >= 0),
  five_wicket_hauls int not null default 0 check (five_wicket_hauls >= 0), three_wicket_hauls int not null default 0 check (three_wicket_hauls >= 0)
);
alter table public.batting_baseline enable row level security;
alter table public.bowling_baseline enable row level security;
drop policy if exists "batting_baseline admin" on public.batting_baseline;
drop policy if exists "bowling_baseline admin" on public.bowling_baseline;
create policy "batting_baseline admin" on public.batting_baseline for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "bowling_baseline admin" on public.bowling_baseline for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

-- ---- latest functions (these replace any older versions) ----
-- If a player's totals are HIGHER than starting stats + recorded matches (someone typed totals directly, or a legacy
-- value was never converted), raise the starting stats to match. Per column the larger value wins, so this can only
-- ever protect numbers, never reduce them.
create or replace function public.adopt_stats_drift() returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into batting_baseline as b (player_id, matches_played, innings, runs_scored, highest_score, centuries, half_centuries, thirties, fours, sixes, balls_faced, not_outs)
  select s.player_id,
    greatest(0, s.matches_played - coalesce(m.matches, 0)), greatest(0, s.innings - coalesce(m.inn, 0)), greatest(0, s.runs_scored - coalesce(m.runs, 0)),
    case when s.highest_score > coalesce(m.hs, 0) then s.highest_score else 0 end,
    greatest(0, s.centuries - coalesce(m.c, 0)), greatest(0, s.half_centuries - coalesce(m.h, 0)), greatest(0, s.thirties - coalesce(m.t, 0)),
    greatest(0, s.fours - coalesce(m.f4, 0)), greatest(0, s.sixes - coalesce(m.f6, 0)), greatest(0, s.balls_faced - coalesce(m.balls, 0)), greatest(0, s.not_outs - coalesce(m.no, 0))
  from batting_stats s
  join players p on p.id = s.player_id
  left join (
    select player_id, count(distinct match_id) matches, count(*) inn, sum(runs) runs, max(runs) hs,
      count(*) filter (where runs >= 100) c, count(*) filter (where runs between 50 and 99) h, count(*) filter (where runs between 30 and 49) t,
      sum(fours) f4, sum(sixes) f6, sum(balls) balls, count(*) filter (where not is_out) no
    from match_batting where player_id is not null group by player_id
  ) m on m.player_id = s.player_id
  on conflict (player_id) do update set
    matches_played = greatest(b.matches_played, excluded.matches_played), innings = greatest(b.innings, excluded.innings),
    runs_scored = greatest(b.runs_scored, excluded.runs_scored), highest_score = greatest(b.highest_score, excluded.highest_score),
    centuries = greatest(b.centuries, excluded.centuries), half_centuries = greatest(b.half_centuries, excluded.half_centuries),
    thirties = greatest(b.thirties, excluded.thirties), fours = greatest(b.fours, excluded.fours), sixes = greatest(b.sixes, excluded.sixes),
    balls_faced = greatest(b.balls_faced, excluded.balls_faced), not_outs = greatest(b.not_outs, excluded.not_outs);

  insert into bowling_baseline as b (player_id, balls_bowled, wickets, runs_conceded, maidens, five_wicket_hauls, three_wicket_hauls)
  select s.player_id,
    greatest(0, overs_to_balls(s.overs_bowled) - coalesce(m.balls, 0)), greatest(0, s.wickets - coalesce(m.w, 0)),
    greatest(0, s.runs_conceded - coalesce(m.r, 0)), greatest(0, s.maidens - coalesce(m.md, 0)),
    greatest(0, s.five_wicket_hauls - coalesce(m.f5, 0)), greatest(0, s.three_wicket_hauls - coalesce(m.f3, 0))
  from bowling_stats s
  join players p on p.id = s.player_id
  left join (
    select player_id, sum(overs_to_balls(overs)) balls, sum(wickets) w, sum(runs) r, sum(maidens) md,
      count(*) filter (where wickets >= 5) f5, count(*) filter (where wickets between 3 and 4) f3
    from match_bowling where player_id is not null group by player_id
  ) m on m.player_id = s.player_id
  on conflict (player_id) do update set
    balls_bowled = greatest(b.balls_bowled, excluded.balls_bowled), wickets = greatest(b.wickets, excluded.wickets),
    runs_conceded = greatest(b.runs_conceded, excluded.runs_conceded), maidens = greatest(b.maidens, excluded.maidens),
    five_wicket_hauls = greatest(b.five_wicket_hauls, excluded.five_wicket_hauls), three_wicket_hauls = greatest(b.three_wicket_hauls, excluded.three_wicket_hauls);
end $$;

create or replace function public.refresh_player_stats(ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into batting_stats (player_id, matches_played, innings, runs_scored, highest_score, centuries, half_centuries, thirties,
    fours, sixes, balls_faced, strike_rate, batting_average, not_outs)
  select t.player_id, t.matches, t.inn, t.runs, t.hs, t.c, t.h, t.th, t.f4, t.f6, t.balls,
    round(case when t.balls > 0 then t.runs::numeric / t.balls * 100 else 0 end, 2),
    round(case when t.inn - t.no > 0 then t.runs::numeric / (t.inn - t.no) end, 2), t.no
  from (
    select p.id as player_id,
      coalesce(b.matches_played, 0) + coalesce(m.matches, 0) as matches, coalesce(b.innings, 0) + coalesce(m.inn, 0) as inn,
      coalesce(b.runs_scored, 0) + coalesce(m.runs, 0) as runs, greatest(coalesce(b.highest_score, 0), coalesce(m.hs, 0)) as hs,
      coalesce(b.centuries, 0) + coalesce(m.c, 0) as c, coalesce(b.half_centuries, 0) + coalesce(m.h, 0) as h,
      coalesce(b.thirties, 0) + coalesce(m.th, 0) as th, coalesce(b.fours, 0) + coalesce(m.f4, 0) as f4,
      coalesce(b.sixes, 0) + coalesce(m.f6, 0) as f6, coalesce(b.balls_faced, 0) + coalesce(m.balls, 0) as balls,
      coalesce(b.not_outs, 0) + coalesce(m.no, 0) as no
    from (select distinct unnest(ids) as id) as p
    join players pl on pl.id = p.id
    left join batting_baseline b on b.player_id = p.id
    left join (
      select player_id, count(distinct match_id) matches, count(*) inn, sum(runs) runs, max(runs) hs,
        count(*) filter (where runs >= 100) c, count(*) filter (where runs between 50 and 99) h, count(*) filter (where runs between 30 and 49) th,
        sum(fours) f4, sum(sixes) f6, sum(balls) balls, count(*) filter (where not is_out) no
      from match_batting where player_id = any(ids) group by player_id
    ) m on m.player_id = p.id
  ) t
  on conflict (player_id) do update set
    matches_played = excluded.matches_played, innings = excluded.innings, runs_scored = excluded.runs_scored,
    highest_score = excluded.highest_score, centuries = excluded.centuries, half_centuries = excluded.half_centuries,
    thirties = excluded.thirties, fours = excluded.fours, sixes = excluded.sixes, balls_faced = excluded.balls_faced,
    strike_rate = excluded.strike_rate, batting_average = excluded.batting_average, not_outs = excluded.not_outs;

  insert into bowling_stats (player_id, overs_bowled, wickets, runs_conceded, maidens, five_wicket_hauls, three_wicket_hauls,
    economy_rate, bowling_average)
  select t.player_id, balls_to_overs(t.balls::int), t.w, t.r, t.md, t.f5, t.f3,
    round(case when t.balls > 0 then t.r::numeric / t.balls * 6 end, 2),
    round(case when t.w > 0 then t.r::numeric / t.w end, 2)
  from (
    select p.id as player_id,
      coalesce(b.balls_bowled, 0) + coalesce(m.balls, 0) as balls, coalesce(b.wickets, 0) + coalesce(m.w, 0) as w,
      coalesce(b.runs_conceded, 0) + coalesce(m.r, 0) as r, coalesce(b.maidens, 0) + coalesce(m.md, 0) as md,
      coalesce(b.five_wicket_hauls, 0) + coalesce(m.f5, 0) as f5, coalesce(b.three_wicket_hauls, 0) + coalesce(m.f3, 0) as f3
    from (select distinct unnest(ids) as id) as p
    join players pl on pl.id = p.id
    left join bowling_baseline b on b.player_id = p.id
    left join (
      select player_id, sum(overs_to_balls(overs)) balls, sum(wickets) w, sum(runs) r, sum(maidens) md,
        count(*) filter (where wickets >= 5) f5, count(*) filter (where wickets between 3 and 4) f3
      from match_bowling where player_id = any(ids) group by player_id
    ) m on m.player_id = p.id
  ) t
  on conflict (player_id) do update set
    overs_bowled = excluded.overs_bowled, wickets = excluded.wickets, runs_conceded = excluded.runs_conceded, maidens = excluded.maidens,
    five_wicket_hauls = excluded.five_wicket_hauls, three_wicket_hauls = excluded.three_wicket_hauls,
    economy_rate = excluded.economy_rate, bowling_average = excluded.bowling_average;
end $$;

create or replace function public.set_player_baseline(p_player uuid, p_bat jsonb, p_bowl jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Admin role required'; end if;
  if not exists (select 1 from players where id = p_player) then raise exception 'Player not found'; end if;
  if coalesce((p_bat->>'notOuts')::int, 0) > coalesce((p_bat->>'innings')::int, 0) then raise exception 'Not outs can''t exceed innings'; end if;
  if coalesce((p_bat->>'highestScore')::int, 0) > coalesce((p_bat->>'runs')::int, 0) then raise exception 'High score can''t exceed total runs'; end if;
  if least(coalesce((p_bat->>'runs')::int, 0), coalesce((p_bat->>'matches')::int, 0), coalesce((p_bat->>'innings')::int, 0), coalesce((p_bat->>'balls')::int, 0),
           coalesce((p_bowl->>'balls')::int, 0), coalesce((p_bowl->>'wickets')::int, 0), coalesce((p_bowl->>'runsConceded')::int, 0)) < 0 then
    raise exception 'Stats can''t be negative'; end if;

  insert into batting_baseline (player_id, matches_played, innings, runs_scored, highest_score, centuries, half_centuries, thirties, fours, sixes, balls_faced, not_outs)
  values (p_player, coalesce((p_bat->>'matches')::int, 0), coalesce((p_bat->>'innings')::int, 0), coalesce((p_bat->>'runs')::int, 0),
    coalesce((p_bat->>'highestScore')::int, 0), coalesce((p_bat->>'centuries')::int, 0), coalesce((p_bat->>'halfCenturies')::int, 0),
    coalesce((p_bat->>'thirties')::int, 0), coalesce((p_bat->>'fours')::int, 0), coalesce((p_bat->>'sixes')::int, 0),
    coalesce((p_bat->>'ballsFaced')::int, 0), coalesce((p_bat->>'notOuts')::int, 0))
  on conflict (player_id) do update set
    matches_played = excluded.matches_played, innings = excluded.innings, runs_scored = excluded.runs_scored, highest_score = excluded.highest_score,
    centuries = excluded.centuries, half_centuries = excluded.half_centuries, thirties = excluded.thirties, fours = excluded.fours,
    sixes = excluded.sixes, balls_faced = excluded.balls_faced, not_outs = excluded.not_outs;

  insert into bowling_baseline (player_id, balls_bowled, wickets, runs_conceded, maidens, five_wicket_hauls, three_wicket_hauls)
  values (p_player, coalesce((p_bowl->>'balls')::int, 0), coalesce((p_bowl->>'wickets')::int, 0), coalesce((p_bowl->>'runsConceded')::int, 0),
    coalesce((p_bowl->>'maidens')::int, 0), coalesce((p_bowl->>'fiveWickets')::int, 0), coalesce((p_bowl->>'threeWickets')::int, 0))
  on conflict (player_id) do update set
    balls_bowled = excluded.balls_bowled, wickets = excluded.wickets, runs_conceded = excluded.runs_conceded, maidens = excluded.maidens,
    five_wicket_hauls = excluded.five_wicket_hauls, three_wicket_hauls = excluded.three_wicket_hauls;

  perform refresh_player_stats(array[p_player]);
end $$;

create or replace function public.import_scorecard(match_payload jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := match_payload->'match';
  v_match uuid; r jsonb; pid uuid; k text; nm text; rl text;
  newmap jsonb := '{}'::jsonb;
  affected uuid[] := '{}';
  v_title text;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Admin role required';
  end if;

  perform adopt_stats_drift();   -- keep any stats entered outside the normal flow before the new match is added

  insert into matches (match_date, team1_id, team2_id, winner_team_id, venue, status)
  values ((m->>'date')::date, (m->>'team1_id')::uuid, (m->>'team2_id')::uuid,
          nullif(m->>'winner_team_id','')::uuid, m->>'venue', 'completed')
  returning id into v_match;

  for r in select * from jsonb_array_elements(coalesce(match_payload->'batting', '[]')) loop
    nm := left(trim(coalesce(r->>'name', '')), 80);
    pid := null;
    if coalesce((r->>'ignore')::boolean, false) then
      if nm = '' then raise exception 'A scorecard-only row needs a name'; end if;
    elsif r ? 'new_player' then
      if nm = '' then raise exception 'A new player needs a name'; end if;
      k := coalesce(nullif(r->'new_player'->>'key', ''), lower(nm));
      if newmap ? k then
        pid := (newmap->>k)::uuid;
      else
        rl := r->'new_player'->>'role';
        if rl is null or rl not in ('Batsman','Bowler','All-Rounder','Wicketkeeper') then rl := 'Batsman'; end if;
        insert into players (name, role) values (nm, rl) returning id into pid;
        newmap := newmap || jsonb_build_object(k, pid);
        insert into team_players (team_id, player_id) values ((r->>'team_id')::uuid, pid) on conflict (team_id, player_id) do nothing;
      end if;
    else
      pid := resolve_player(r->>'player_id', r->>'name');
      if nm = '' then select name into nm from players where id = pid; end if;
    end if;

    insert into match_batting (match_id, player_id, player_name, team_id, runs, balls, fours, sixes, is_out, strike_rate, dismissal, batting_order)
    values (v_match, pid, nm, (r->>'team_id')::uuid,
      coalesce((r->>'runs')::int,0), coalesce((r->>'balls')::int,0),
      coalesce((r->>'fours')::int,0), coalesce((r->>'sixes')::int,0),
      coalesce((r->>'is_out')::boolean, true),
      case when coalesce((r->>'balls')::int,0) > 0
           then round((r->>'runs')::numeric / (r->>'balls')::int * 100, 2) else 0 end,
      nullif(left(trim(coalesce(r->>'dismissal','')), 120), ''),
      nullif(coalesce((r->>'batting_order')::int, 0), 0));
    if pid is not null then affected := affected || pid; end if;
  end loop;

  for r in select * from jsonb_array_elements(coalesce(match_payload->'bowling', '[]')) loop
    nm := left(trim(coalesce(r->>'name', '')), 80);
    pid := null;
    if coalesce((r->>'ignore')::boolean, false) then
      if nm = '' then raise exception 'A scorecard-only row needs a name'; end if;
    elsif r ? 'new_player' then
      if nm = '' then raise exception 'A new player needs a name'; end if;
      k := coalesce(nullif(r->'new_player'->>'key', ''), lower(nm));
      if newmap ? k then
        pid := (newmap->>k)::uuid;
      else
        rl := r->'new_player'->>'role';
        if rl is null or rl not in ('Batsman','Bowler','All-Rounder','Wicketkeeper') then rl := 'Bowler'; end if;
        insert into players (name, role) values (nm, rl) returning id into pid;
        newmap := newmap || jsonb_build_object(k, pid);
        insert into team_players (team_id, player_id) values ((r->>'team_id')::uuid, pid) on conflict (team_id, player_id) do nothing;
      end if;
    else
      pid := resolve_player(r->>'player_id', r->>'name');
      if nm = '' then select name into nm from players where id = pid; end if;
    end if;

    insert into match_bowling (match_id, player_id, player_name, team_id, overs, maidens, runs, wickets, economy)
    values (v_match, pid, nm, (r->>'team_id')::uuid,
      (r->>'overs')::numeric, coalesce((r->>'maidens')::int,0),
      coalesce((r->>'runs')::int,0), coalesce((r->>'wickets')::int,0),
      case when overs_to_balls((r->>'overs')::numeric) > 0
           then round((r->>'runs')::numeric / overs_to_balls((r->>'overs')::numeric) * 6, 2) end);
    if pid is not null then affected := affected || pid; end if;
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

create or replace function public.delete_match(p_match_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_t1 uuid; v_t2 uuid; affected uuid[];
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Admin role required'; end if;
  perform adopt_stats_drift();
  select team1_id, team2_id into v_t1, v_t2 from matches where id = p_match_id;
  if v_t1 is null then raise exception 'Match not found'; end if;

  select coalesce(array_agg(distinct x.pid), '{}') into affected from (
    select player_id as pid from match_batting where match_id = p_match_id and player_id is not null
    union select player_id from match_bowling where match_id = p_match_id and player_id is not null) x;

  delete from matches where id = p_match_id;
  perform refresh_player_stats(affected);
  perform refresh_team_stats(array[v_t1, v_t2]);
end $$;

create or replace function public.db_version() returns int language sql immutable as $$ select 8 $$;

revoke all on function public.adopt_stats_drift() from public, anon, authenticated;
revoke all on function public.refresh_player_stats(uuid[]) from public, anon, authenticated;
revoke all on function public.refresh_team_stats(uuid[]) from public, anon, authenticated;
revoke all on function public.set_player_baseline(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.set_player_baseline(uuid, jsonb, jsonb) to authenticated;
revoke all on function public.import_scorecard(jsonb) from public, anon;
grant execute on function public.import_scorecard(jsonb) to authenticated;
revoke all on function public.delete_match(uuid) from public, anon;
grant execute on function public.delete_match(uuid) to authenticated;
grant execute on function public.db_version() to anon, authenticated;

-- ---- one-time: protect existing numbers, then rebuild every player's totals ----
select public.adopt_stats_drift();
select public.refresh_player_stats(array(select id from public.players));

commit;

-- ---- status: every row should say true ----
select check_name, ok from (values
  ('starting-stats tables exist', to_regclass('public.batting_baseline') is not null and to_regclass('public.bowling_baseline') is not null),
  ('scorecards can hold scorecard-only names', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'match_batting' and column_name = 'player_name')),
  ('import adds to starting stats (latest import function)', position('adopt_stats_drift' in pg_get_functiondef('public.import_scorecard(jsonb)'::regprocedure)) > 0 and position('ignore' in pg_get_functiondef('public.import_scorecard(jsonb)'::regprocedure)) > 0),
  ('delete keeps starting stats (latest delete function)', position('adopt_stats_drift' in pg_get_functiondef('public.delete_match(uuid)'::regprocedure)) > 0),
  ('database version is 8', public.db_version() = 8)
) as t(check_name, ok);
