-- =====================================================================
-- CricketIQ — migration 003: dismissal text on batting rows
-- Run AFTER 001 and 002. Adds match_batting.dismissal ("c Rao b Khan", "not out", ...)
-- and teaches import_scorecard to store it. Safe to run more than once.
-- =====================================================================

alter table public.match_batting add column if not exists dismissal text;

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
    insert into match_batting (match_id, player_id, team_id, runs, balls, fours, sixes, is_out, strike_rate, dismissal)
    values (v_match, pid, (r->>'team_id')::uuid,
      coalesce((r->>'runs')::int,0), coalesce((r->>'balls')::int,0),
      coalesce((r->>'fours')::int,0), coalesce((r->>'sixes')::int,0),
      coalesce((r->>'is_out')::boolean, true),
      case when coalesce((r->>'balls')::int,0) > 0
           then round((r->>'runs')::numeric / (r->>'balls')::int * 100, 2) else 0 end,
      nullif(left(trim(coalesce(r->>'dismissal','')), 120), ''));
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
