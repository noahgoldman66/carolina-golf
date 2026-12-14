-- Carolina Golf — "21" short game competition + head-to-head results.
-- Paste into the Supabase SQL Editor and click Run (safe to re-run).

create table if not exists h2h_matches (
  id text primary key,
  drill_id text not null references drills(id),
  date text not null,
  created_at timestamptz not null default now(),
  recorded_by text not null references players(id),
  winners text[] not null,
  losers text[] not null);
create index if not exists h2h_matches_date_idx on h2h_matches (date);

alter table h2h_matches enable row level security;
drop policy if exists "public read write" on h2h_matches;
create policy "public read write" on h2h_matches for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on h2h_matches to anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'h2h_matches') then
    alter publication supabase_realtime add table public.h2h_matches;
  end if;
end $$;

insert into drills (id, name, category, scoring_type, direction, goal_type, benchmark, unit, instructions, timer_minutes, tool, "decimal", step, max_value, archived, sort_order)
values ('21', '21', 'Short Game', 'pass_fail', 'higher', 'pass', 1, '',
  'Short game competition with 2-4 people. You know the rules! Make sure the winner records the results for head to head records after each competition. In a 3 man comp, 1 winner and 2 losers. In a team comp, winning team each get a win, losing team each get a loss.',
  null, 'h2h', false, 1, null, false, (select coalesce(max(sort_order), 0) + 1 from drills))
on conflict (id) do nothing;
