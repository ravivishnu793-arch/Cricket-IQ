-- =====================================================================
-- CricketIQ — migration 007: complete scorecards, with "scorecard-only" names
--
-- A scorecard row can now be one of:
--   * an existing player              -> counts toward that player's career stats (as before)
--   * a NEW player created on import   -> added to the Players list (and the batting/bowling team) and counted
--   * a scorecard-only name ("ignore") -> saved on the match and shown in the public archive,
--                                         but NOT added to Players and NOT counted in any career total
-- Run AFTER 001-005 (006 is optional and can be run before or after). Safe to re-run. All-or-nothing (one transaction).
-- =====================================================================
begin;

alter table public.match_batting alter column player_id drop not null;
alter table public.match_bowling alter column player_id drop not null;
alter table public.match_batting add column if not exists player_name text;   -- the name as shown on the scorecard
alter table public.match_bowling add column if not exists player_name text;
alter table public.match_batting add column if not exists batting_order int;   -- also added by 006; harmless if it already exists

-- existing rows: remember today's registered name
update public.match_batting b set player_name = p.name from public.players p where p.id = b.player_id and b.player_name is null;
update public.match_bowling b set player_name = p.name from public.players p where p.id = b.player_id and b.player_name is null;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'match_batting_has_name') then
    alter table public.match_batting add constraint match_batting_has_name check (player_id is not null or player_name is not null);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'match_bowling_has_name') then
    alter table public.match_bowling add constraint match_bowling_has_name check (player_id is not null or player_name is not null);
  end if;
end $$;

-- Payload row fields (batting and bowling rows):
--   name        the scorecard name (editable in the review screen)
--   player_id   an existing player, OR
--   new_player  {"key": "...", "role": "Batsman"}   create this player (same key = same person in batting and bowling), OR
--   ignore      true                                 scorecard-only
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
revoke all on function public.import_scorecard(jsonb) from public, anon;
grant execute on function public.import_scorecard(jsonb) to authenticated;

-- delete_match: scorecard-only rows have no player, so skip them when collecting who to recalculate
create or replace function public.delete_match(p_match_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_t1 uuid; v_t2 uuid; affected uuid[];
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Admin role required'; end if;
  select team1_id, team2_id into v_t1, v_t2 from matches where id = p_match_id;
  if v_t1 is null then raise exception 'Match not found'; end if;

  select coalesce(array_agg(distinct x.pid), '{}') into affected from (
    select player_id as pid from match_batting where match_id = p_match_id and player_id is not null
    union select player_id from match_bowling where match_id = p_match_id and player_id is not null) x;

  delete from matches where id = p_match_id;
  perform refresh_player_stats(affected);
  perform refresh_team_stats(array[v_t1, v_t2]);
end $$;
revoke all on function public.delete_match(uuid) from public, anon;
grant execute on function public.delete_match(uuid) to authenticated;

commit;
