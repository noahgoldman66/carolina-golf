-- Carolina Golf: phone push queue (OneSignal). Run once in Supabase → SQL Editor.
-- The app inserts one row per push; a Database Webhook on INSERT calls the "send-push" Edge Function.
create table if not exists push_queue (
  id text primary key,
  target_player_id text not null,          -- players.id (= OneSignal External ID) or 'ALL'
  title text not null check (char_length(title) <= 80),
  message text not null check (char_length(message) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists push_queue_created_idx on push_queue (created_at desc);

-- The browser may only ADD rows: it can't read, edit or delete the queue.
alter table push_queue enable row level security;
revoke all on push_queue from anon, authenticated;
grant insert on push_queue to anon, authenticated;
drop policy if exists "app can queue pushes" on push_queue;
create policy "app can queue pushes" on push_queue for insert to anon, authenticated with check (true);
