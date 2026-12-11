-- BT accounts, guests, play telemetry. Accessed only from the Next.js server (postgres role / service role).
-- RLS is enabled with no policies, so the public anon key can never read or write these tables.

create table if not exists bt_users (
  id          text primary key check (id ~ '^[a-z0-9_]{4,16}$'),
  pw          text not null,
  created_at  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  from_guest  text
);

create table if not exists bt_players (
  key          text primary key,                 -- g:<uuid> for guests, m:<id> for members
  kind         text not null check (kind in ('guest', 'member')),
  user_id      text references bt_users(id) on delete cascade,
  created_at   timestamptz not null default now(),
  last_seen    timestamptz not null default now(),
  seasons      int not null default 0,
  matches      int not null default 0,
  wins         int not null default 0,
  losses       int not null default 0,
  draws        int not null default 0,
  victories    int not null default 0,
  best_reach   int not null default 0,
  last_reach   int not null default 0,
  total_hr     int not null default 0,
  last_hp      int,
  last_chem    text not null default '',
  converted_to text
);
create index if not exists bt_players_kind_created on bt_players (kind, created_at desc);
create index if not exists bt_players_last_seen on bt_players (last_seen desc);

create table if not exists bt_events (
  id    bigserial primary key,
  type  text not null,
  key   text not null,
  at    timestamptz not null default now(),
  data  jsonb not null default '{}'::jsonb
);
create index if not exists bt_events_at on bt_events (at desc);
create index if not exists bt_events_type_at on bt_events (type, at desc);

create table if not exists bt_login_fail (
  id        text primary key,
  count     int not null default 0,
  first_at  timestamptz not null default now()
);

alter table bt_users      enable row level security;
alter table bt_players    enable row level security;
alter table bt_events     enable row level security;
alter table bt_login_fail enable row level security;
