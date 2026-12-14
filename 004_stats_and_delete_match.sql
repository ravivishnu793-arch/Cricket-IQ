-- =====================================================================
-- CricketIQ — migration 004
--   * new career stats: 30s (scores of 30-49) and 3-wicket hauls (3 or 4 wickets in an innings)
--   * delete_match(): admin-only; removes a match and its scorecard, then recalculates stats
-- Run AFTER 001, 002 and 003. Safe to run more than once.
-- (A player can already be in many teams: team_players allows it. No change needed here.)
-- =====================================================================

alter table public.batting_stats add column if not exists thirties int not null default 0;
alter table public.bowling_stats add column if not exists three_wicket_hauls int not null default 0;

create or replace function public.refresh_player_stats(ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into batting_stats (player_id, matches_played, innings, runs_scored, highest_score, centuries,
    half_centuries, thirties, fours, sixes, balls_faced, strike_rate, batting_average, not_outs)
  select player_id,
    count(distinct match_id), count(*), sum(runs), max(runs),
    count(*) filter (where runs >= 100),
    count(*) filter (where runs between 50 and 99),
    count(*) filter (where runs between 30 and 49),
    sum(fours), sum(sixes), sum(balls),
    round(case when sum(balls) > 0 then sum(runs)::numeric / sum(balls) * 100 else 0 end, 2),
    round(case when count(*) filter (where is_out) > 0
               then sum(runs)::numeric / count(*) filter (where is_out) end, 2),
    count(*) filter (where not is_out)
  from match_batting where player_id = any(ids) group by player_id
  on conflict (player_id) do update set
    matches_played = excluded.matches_played, innings = excluded.innings,
    runs_scored = excluded.runs_scored, highest_score = excluded.highest_score,
    centuries = excluded.centuries, half_centuries = excluded.half_centuries, thirties = excluded.thirties,
    fours = excluded.fours, sixes = excluded.sixes, balls_faced = excluded.balls_faced,
    strike_rate = excluded.strike_rate, batting_average = excluded.batting_average,
    not_outs = excluded.not_outs;

  insert into bowling_stats (player_id, overs_bowled, wickets, runs_conceded, maidens,
    economy_rate, bowling_average, five_wicket_hauls, three_wicket_hauls)
  select player_id,
    balls_to_overs(sum(overs_to_balls(overs))::int),
    sum(wickets), sum(runs), sum(maidens),
    round(case when sum(overs_to_balls(overs)) > 0
               then sum(runs)::numeric / sum(overs_to_balls(overs)) * 6 end, 2),
    round(case when sum(wickets) > 0 then sum(runs)::numeric / sum(wickets) end, 2),
    count(*) filter (where wickets >= 5),
    count(*) filter (where wickets between 3 and 4)
  from match_bowling where player_id = any(ids) group by player_id
  on conflict (player_id) do update set
    overs_bowled = excluded.overs_bowled, wickets = excluded.wickets,
    runs_conceded = excluded.runs_conceded, maidens = excluded.maidens,
    economy_rate = excluded.economy_rate, bowling_average = excluded.bowling_average,
    five_wicket_hauls = excluded.five_wicket_hauls, three_wicket_hauls = excluded.three_wicket_hauls;
end $$;

-- Delete a match (fixture + scorecard). Career stats are rebuilt from the matches that remain.
-- A player whose ONLY batting (or bowling) record was in this match gets that part reset to zero.
create or replace function public.delete_match(p_match_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_t1 uuid; v_t2 uuid;
  batters uuid[]; bowlers uuid[]; affected uuid[];
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Admin role required';
  end if;

  select team1_id, team2_id into v_t1, v_t2 from matches where id = p_match_id;
  if v_t1 is null then raise exception 'Match not found'; end if;

  select coalesce(array_agg(distinct player_id), '{}') into batters from match_batting where match_id = p_match_id;
  select coalesce(array_agg(distinct player_id), '{}') into bowlers from match_bowling where match_id = p_match_id;
  affected := batters || bowlers;

  delete from matches where id = p_match_id;          -- cascades to match_batting / match_bowling / match_fielding

  perform refresh_player_stats(affected);

  update batting_stats set matches_played = 0, innings = 0, runs_scored = 0, highest_score = 0, centuries = 0,
      half_centuries = 0, thirties = 0, fours = 0, sixes = 0, balls_faced = 0, strike_rate = 0, batting_average = null, not_outs = 0
    where player_id = any(batters) and not exists (select 1 from match_batting b where b.player_id = batting_stats.player_id);
  update bowling_stats set overs_bowled = 0, wickets = 0, runs_conceded = 0, maidens = 0,
      economy_rate = null, bowling_average = null, five_wicket_hauls = 0, three_wicket_hauls = 0
    where player_id = any(bowlers) and not exists (select 1 from match_bowling b where b.player_id = bowling_stats.player_id);

  perform refresh_team_stats(array[v_t1, v_t2]);
end $$;
revoke all on function public.delete_match(uuid) from public, anon;
grant execute on function public.delete_match(uuid) to authenticated;
