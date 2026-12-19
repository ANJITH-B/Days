-- The schema predates this service (enum values are stored in upper case), so
-- each table is created only if missing, matching the existing definition, and
-- the rest of this file adds what the API needs on top.

create table if not exists profiles (
  user_id        uuid primary key,
  user_name      varchar(255) not null,
  timezone       varchar(255) not null,
  week_starts_on integer not null check (week_starts_on >= 0 and week_starts_on <= 6)
);

create table if not exists routines (
  routine_id   uuid primary key,
  user_id      uuid not null references profiles (user_id) on delete cascade,
  routine_name varchar(255) not null,
  description  varchar(255) not null,
  category     varchar(255) not null,
  is_active    boolean not null,
  created_at   timestamptz not null,
  updated_at   timestamptz not null
);
create index if not exists idx_routines_user_id on routines (user_id);

create table if not exists actions (
  action_id        uuid primary key,
  routine_id       uuid not null references routines (routine_id) on delete cascade,
  user_id          uuid not null references profiles (user_id) on delete cascade,
  name             varchar(255) not null,
  status           varchar(255) not null check (status in ('ACTIVE', 'PAUSED', 'COMPLETED')),
  mode             varchar(255) not null check (mode in ('REPETITIVE', 'PROGRESSIVE')),
  time_gap         varchar(255) check (time_gap in ('DAILY', 'WEEKLY', 'MONTHLY')),
  interval_value   integer check (interval_value >= 1),
  sequence_order   integer,
  progression_type varchar(255) check (progression_type in ('ONE_AFTER_ANOTHER', 'EACH_ACTION_PER_DAY')),
  created_at       timestamptz not null
);
create index if not exists idx_actions_routine_progression_sequence
  on actions (routine_id, progression_type, sequence_order);

create table if not exists daily_action_instances (
  instance_id    uuid primary key,
  action_id      uuid not null references actions (action_id) on delete cascade,
  routine_id     uuid not null references routines (routine_id) on delete cascade,
  user_id        uuid not null references profiles (user_id) on delete cascade,
  scheduled_date date not null,
  status         varchar(255) not null check (status in ('PENDING', 'COMPLETED', 'SKIPPED', 'RESCHEDULED')),
  rescheduled_to date,
  completed_at   timestamptz,
  constraint uk_action_scheduled_date unique (action_id, scheduled_date)
);
create index if not exists idx_daily_action_instances_user_scheduled_date
  on daily_action_instances (user_id, scheduled_date);

-- ---------------------------------------------------------------------------
-- Additions
-- ---------------------------------------------------------------------------

-- Defaults, so inserts only name what they mean.
alter table routines
  alter column routine_id  set default gen_random_uuid(),
  alter column description set default '',
  alter column category    set default 'General',
  alter column is_active   set default true,
  alter column created_at  set default now(),
  alter column updated_at  set default now();
alter table actions
  alter column action_id  set default gen_random_uuid(),
  alter column status     set default 'ACTIVE',
  alter column created_at set default now();
alter table daily_action_instances
  alter column instance_id set default gen_random_uuid(),
  alter column status      set default 'PENDING';

-- Insertion order, so a day's checklist keeps a stable order.
alter table daily_action_instances add column if not exists position bigint generated always as identity;

do $$
begin
  -- Deleting a Supabase user deletes their profile and, through it, all their data.
  if not exists (select 1 from pg_constraint where conname = 'profiles_user_id_auth_fkey') then
    alter table profiles add constraint profiles_user_id_auth_fkey
      foreign key (user_id) references auth.users (id) on delete cascade;
  end if;

  -- Exactly one of the two configs, matching the mode.
  if not exists (select 1 from pg_constraint where conname = 'actions_mode_config_check') then
    alter table actions add constraint actions_mode_config_check check (
      (mode = 'REPETITIVE'
        and time_gap is not null and interval_value is not null
        and sequence_order is null and progression_type is null)
      or
      (mode = 'PROGRESSIVE'
        and sequence_order is not null and progression_type is not null
        and time_gap is null and interval_value is null)
    );
  end if;
end $$;

-- Supabase exposes the public schema through its Data API using the public key.
-- RLS with no policies blocks that path; the Go API connects as the table owner
-- (postgres), which isn't subject to RLS.
alter table profiles enable row level security;
alter table routines enable row level security;
alter table actions enable row level security;
alter table daily_action_instances enable row level security;
