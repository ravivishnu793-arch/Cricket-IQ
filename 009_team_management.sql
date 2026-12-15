-- CricketIQ — 009: team management stats, leadership, and roster fields
-- Run in Supabase SQL Editor after 008_repair_latest.sql.
begin;

alter table public.teams
  add column if not exists captain_id uuid,
  add column if not exists vice_captain_id uuid,
  add column if not exists wins integer not null default 0,
  add column if not exists losses integer not null default 0;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'teams_captain_id_fkey') then
    alter table public.teams add constraint teams_captain_id_fkey
      foreign key (captain_id) references public.players(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'teams_vice_captain_id_fkey') then
    alter table public.teams add constraint teams_vice_captain_id_fkey
      foreign key (vice_captain_id) references public.players(id) on delete set null;
  end if;
end $$;

create table if not exists public.team_players (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  is_captain boolean not null default false,
  created_at timestamptz not null default now(),
  unique (team_id, player_id)
);
alter table public.team_players add column if not exists is_captain boolean not null default false;

update public.teams set wins = matches_won, losses = matches_lost;

create or replace function public.refresh_team_stats(ids uuid[]) returns void
language sql security definer set search_path = public as $$
  update public.teams t set
    matches_played = s.played,
    matches_won = s.won,
    matches_lost = s.played - s.won,
    wins = s.won,
    losses = s.played - s.won,
    win_percentage = case when s.played > 0 then round(s.won::numeric / s.played * 100, 2) else 0 end
  from (
    select t2.id,
      count(m.id)::integer as played,
      (count(m.id) filter (where m.winner_team_id = t2.id))::integer as won
    from public.teams t2
    left join public.matches m on m.status = 'completed' and t2.id in (m.team1_id, m.team2_id)
    where t2.id = any(ids) group by t2.id
  ) s where t.id = s.id
$$;

alter table public.team_players enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'team_players' and policyname = 'team_players public read') then
    create policy "team_players public read" on public.team_players for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'team_players' and policyname = 'team_players admin write') then
    create policy "team_players admin write" on public.team_players for all to authenticated
      using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
  end if;
end $$;

revoke all on function public.refresh_team_stats(uuid[]) from public, anon, authenticated;
create or replace function public.db_version() returns int language sql immutable as $$ select 9 $$;
grant execute on function public.db_version() to anon, authenticated;

commit;

select check_name, ok from (values
  ('team leadership and manual stats columns exist',
    exists (select 1 from information_schema.columns where table_schema='public' and table_name='teams' and column_name='captain_id') and
    exists (select 1 from information_schema.columns where table_schema='public' and table_name='teams' and column_name='vice_captain_id') and
    exists (select 1 from information_schema.columns where table_schema='public' and table_name='teams' and column_name='wins') and
    exists (select 1 from information_schema.columns where table_schema='public' and table_name='teams' and column_name='losses')),
  ('team_players exists', to_regclass('public.team_players') is not null),
  ('database version is 9', public.db_version() = 9)
) as t(check_name, ok);
