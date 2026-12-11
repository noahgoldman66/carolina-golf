-- Carolina Golf — turn on Supabase Realtime so new scores, dethrone alerts and badge posts
-- appear instantly on every phone. Paste into the Supabase SQL Editor and click Run (safe to re-run).
do $$
declare t text;
begin
  foreach t in array array['scores','dethrone_alerts','feed_events','player_badges','challenges','practice_plans','players'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
