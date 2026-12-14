-- =====================================================================
-- CricketIQ — migration 006: remember the batting order
-- Scorecards list batters in batting order. From now on the importer stores each batter's position
-- (1 = opened, 2 = opened, 3 = first drop ...). The AI analyst uses it to judge openers vs finishers.
-- Matches imported before this migration have no position (NULL). Safe to re-run. Then run 007.
-- =====================================================================

alter table public.match_batting add column if not exists batting_order int;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'match_batting_order_range') then
    alter table public.match_batting add constraint match_batting_order_range check (batting_order is null or batting_order between 1 and 20);
  end if;
end $$;

-- NOTE: the import function itself is updated in 007, which stores the batting order. Run 007 after this.
