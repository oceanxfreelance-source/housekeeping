-- =============================================================================
-- OceanX Housekeeping — core schema
-- Tables, types, constraints and indexes. Every customer-owned row carries an
-- owner_id and composite foreign keys guarantee that a row can only reference
-- rows owned by the same user (RLS alone does not protect foreign keys).
-- =============================================================================

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- Enumerated types
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('user', 'admin');
create type public.housekeeping_state as enum ('clean', 'dirty', 'in_progress', 'cleaned');
create type public.stay_status as enum ('reserved', 'checked_in', 'checked_out', 'cancelled', 'no_show');
create type public.task_status as enum ('pending', 'in_progress', 'completed', 'cancelled');
create type public.task_priority as enum ('low', 'normal', 'high', 'urgent');
create type public.task_type as enum ('checkout', 'stayover', 'pre_arrival', 'deep_clean', 'other');
create type public.maintenance_status as enum ('open', 'in_progress', 'resolved');
create type public.billing_cycle as enum ('monthly', 'annual');
create type public.subscription_status as enum ('trialing', 'pending_payment', 'active', 'expired', 'suspended');
create type public.payment_status as enum ('submitted', 'verified', 'rejected');

-- ---------------------------------------------------------------------------
-- Helpers used by constraints
-- ---------------------------------------------------------------------------
create or replace function public.is_valid_timezone(tz text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = tz);
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone text check (phone is null or char_length(phone) <= 40),
  company_name text check (company_name is null or char_length(company_name) <= 120),
  timezone text not null default 'Indian/Maldives' check (public.is_valid_timezone(timezone)),
  role public.user_role not null default 'user',
  default_property_id uuid,
  -- notification preferences
  notify_arrivals boolean not null default true,
  notify_departures boolean not null default true,
  notify_cleaning_required boolean not null default true,
  notify_pending_tasks boolean not null default true,
  notify_overdue_tasks boolean not null default true,
  notify_cleaning_completed boolean not null default true,
  notification_lead_days smallint not null default 1 check (notification_lead_days between 0 and 7),
  notifications_generated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Properties
-- ---------------------------------------------------------------------------
create table public.properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  address text check (address is null or char_length(address) <= 300),
  description text check (description is null or char_length(description) <= 2000),
  contact_number text check (contact_number is null or char_length(contact_number) <= 40),
  notes text check (notes is null or char_length(notes) <= 2000),
  timezone text not null default 'Indian/Maldives' check (public.is_valid_timezone(timezone)),
  checkin_time time not null default '14:00',
  checkout_time time not null default '12:00',
  auto_create_cleaning_task boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);
create index properties_owner_idx on public.properties (owner_id);
create index properties_name_trgm_idx on public.properties (owner_id, lower(name));

alter table public.profiles
  add constraint profiles_default_property_fk
  foreign key (default_property_id) references public.properties (id) on delete set null;

-- ---------------------------------------------------------------------------
-- Rooms
-- ---------------------------------------------------------------------------
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  property_id uuid not null,
  room_number text not null check (char_length(btrim(room_number)) between 1 and 20),
  name text check (name is null or char_length(name) <= 80),
  room_type text not null default 'Standard' check (char_length(room_type) between 1 and 60),
  description text check (description is null or char_length(description) <= 2000),
  capacity smallint not null default 2 check (capacity between 1 and 50),
  notes text check (notes is null or char_length(notes) <= 2000),
  maintenance_notes text check (maintenance_notes is null or char_length(maintenance_notes) <= 2000),
  out_of_service boolean not null default false,
  housekeeping_status public.housekeeping_state not null default 'clean',
  housekeeping_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (property_id, owner_id) references public.properties (id, owner_id) on delete cascade,
  unique (id, owner_id),
  unique (id, property_id)
);
create unique index rooms_property_number_uidx on public.rooms (property_id, lower(btrim(room_number)));
create index rooms_owner_idx on public.rooms (owner_id);
create index rooms_property_idx on public.rooms (property_id);

-- ---------------------------------------------------------------------------
-- Guests
-- ---------------------------------------------------------------------------
create table public.guests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 120),
  phone text not null check (char_length(btrim(phone)) between 3 and 40),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  country text check (country is null or char_length(country) <= 80),
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);
create index guests_owner_idx on public.guests (owner_id);
create index guests_owner_name_idx on public.guests (owner_id, lower(full_name));

-- ---------------------------------------------------------------------------
-- Stays (a guest's occupancy of a room)
--  arrival_date / expected_checkout_date are property-local calendar dates.
--  checked_in_at / actual_checkout_at are the real timestamps.
-- ---------------------------------------------------------------------------
create table public.stays (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  property_id uuid not null,
  room_id uuid not null,
  guest_id uuid not null,
  number_of_guests smallint not null default 1 check (number_of_guests between 1 and 50),
  arrival_date date not null,
  expected_checkout_date date not null,
  checked_in_at timestamptz,
  actual_checkout_at timestamptz,
  status public.stay_status not null default 'reserved',
  notes text check (notes is null or char_length(notes) <= 2000),
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (property_id, owner_id) references public.properties (id, owner_id) on delete cascade,
  foreign key (room_id, owner_id) references public.rooms (id, owner_id) on delete cascade,
  foreign key (room_id, property_id) references public.rooms (id, property_id) on delete cascade,
  foreign key (guest_id, owner_id) references public.guests (id, owner_id) on delete restrict,
  unique (id, owner_id),
  constraint stays_dates_valid check (expected_checkout_date > arrival_date),
  constraint stays_checked_in_has_timestamp check (status <> 'checked_in' or checked_in_at is not null),
  constraint stays_checked_out_has_timestamps check (
    status <> 'checked_out' or (checked_in_at is not null and actual_checkout_at is not null)
  ),
  constraint stays_checkout_after_checkin check (
    actual_checkout_at is null or checked_in_at is null or actual_checkout_at >= checked_in_at
  ),
  -- Business rule 1: no overlapping active stays in the same room.
  constraint stays_no_overlap exclude using gist (
    room_id with =,
    daterange(arrival_date, expected_checkout_date, '[)') with &&
  ) where (status in ('reserved', 'checked_in'))
);
-- Only one guest party can be physically checked in to a room at once.
create unique index stays_one_checked_in_per_room on public.stays (room_id) where status = 'checked_in';
create index stays_owner_idx on public.stays (owner_id);
create index stays_room_dates_idx on public.stays (room_id, arrival_date, expected_checkout_date);
create index stays_guest_idx on public.stays (guest_id);
create index stays_property_arrival_idx on public.stays (property_id, arrival_date);
create index stays_property_departure_idx on public.stays (property_id, expected_checkout_date);
create index stays_status_idx on public.stays (owner_id, status);

-- ---------------------------------------------------------------------------
-- Housekeeping tasks
-- ---------------------------------------------------------------------------
create table public.housekeeping_tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  property_id uuid not null,
  room_id uuid not null,
  stay_id uuid,
  task_type public.task_type not null default 'checkout',
  scheduled_date date not null,
  assigned_to text check (assigned_to is null or char_length(assigned_to) <= 120),
  priority public.task_priority not null default 'normal',
  notes text check (notes is null or char_length(notes) <= 2000),
  status public.task_status not null default 'pending',
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  duration_seconds integer generated always as (
    case when started_at is not null and completed_at is not null
      then floor(extract(epoch from (completed_at - started_at)))::integer
    end
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (property_id, owner_id) references public.properties (id, owner_id) on delete cascade,
  foreign key (room_id, owner_id) references public.rooms (id, owner_id) on delete cascade,
  foreign key (room_id, property_id) references public.rooms (id, property_id) on delete cascade,
  foreign key (stay_id, owner_id) references public.stays (id, owner_id) on delete set null (stay_id),
  constraint tasks_pending_has_no_times check (status <> 'pending' or (started_at is null and completed_at is null)),
  constraint tasks_in_progress_started check (status <> 'in_progress' or (started_at is not null and completed_at is null)),
  -- Business rule 4: completion requires a valid start time.
  constraint tasks_completed_valid check (
    status <> 'completed' or (started_at is not null and completed_at is not null and completed_at >= started_at)
  )
);
create index tasks_owner_idx on public.housekeeping_tasks (owner_id);
create index tasks_room_idx on public.housekeeping_tasks (room_id, scheduled_date desc);
create index tasks_property_date_idx on public.housekeeping_tasks (property_id, scheduled_date);
create index tasks_status_idx on public.housekeeping_tasks (owner_id, status, scheduled_date);
create index tasks_stay_idx on public.housekeeping_tasks (stay_id);

-- ---------------------------------------------------------------------------
-- Maintenance records
-- ---------------------------------------------------------------------------
create table public.maintenance_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  property_id uuid not null,
  room_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text check (description is null or char_length(description) <= 4000),
  status public.maintenance_status not null default 'open',
  priority public.task_priority not null default 'normal',
  reported_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolution_notes text check (resolution_notes is null or char_length(resolution_notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (property_id, owner_id) references public.properties (id, owner_id) on delete cascade,
  foreign key (room_id, owner_id) references public.rooms (id, owner_id) on delete cascade,
  foreign key (room_id, property_id) references public.rooms (id, property_id) on delete cascade,
  constraint maintenance_resolved_time check (status <> 'resolved' or resolved_at is not null)
);
create index maintenance_owner_idx on public.maintenance_records (owner_id);
create index maintenance_room_idx on public.maintenance_records (room_id, reported_at desc);

-- ---------------------------------------------------------------------------
-- Activity history (append-only)
-- ---------------------------------------------------------------------------
create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  property_id uuid references public.properties (id) on delete cascade,
  room_id uuid,
  entity_type text not null check (entity_type in ('property', 'room', 'guest', 'stay', 'task', 'maintenance')),
  entity_id uuid,
  action text not null check (char_length(action) <= 60),
  message text not null check (char_length(message) <= 500),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index activity_owner_idx on public.activity_log (owner_id, created_at desc);
create index activity_room_idx on public.activity_log (room_id, created_at desc);

-- ---------------------------------------------------------------------------
-- In-app notifications
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  property_id uuid references public.properties (id) on delete cascade,
  type text not null check (type in (
    'arrival', 'departure', 'cleaning_required', 'pending_tasks', 'task_overdue', 'cleaning_completed', 'subscription'
  )),
  title text not null check (char_length(title) <= 160),
  body text check (body is null or char_length(body) <= 500),
  link text check (link is null or (link like '/%' and char_length(link) <= 300)),
  dedupe_key text check (dedupe_key is null or char_length(dedupe_key) <= 200),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (owner_id, dedupe_key)
);
create index notifications_owner_idx on public.notifications (owner_id, created_at desc);
create index notifications_unread_idx on public.notifications (owner_id) where read_at is null;

-- ---------------------------------------------------------------------------
-- Subscription & manual payments
-- ---------------------------------------------------------------------------
create table public.app_settings (
  id boolean primary key default true check (id),
  plan_name text not null default 'OceanX Housekeeping',
  currency text not null default 'MVR',
  monthly_price numeric(10, 2) not null default 149 check (monthly_price >= 0),
  annual_price numeric(10, 2) not null default 1490 check (annual_price >= 0),
  trial_days smallint not null default 14 check (trial_days between 0 and 90),
  bank_name text,
  account_name text,
  account_number text,
  payment_instructions text,
  support_email text,
  support_phone text,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
insert into public.app_settings (id) values (true);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  status public.subscription_status not null default 'pending_payment',
  billing_cycle public.billing_cycle,
  trial_ends_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  suspended_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscription_active_has_period check (
    status <> 'active' or (current_period_start is not null and current_period_end is not null and billing_cycle is not null)
  ),
  constraint subscription_trial_has_end check (status <> 'trialing' or trial_ends_at is not null)
);

create table public.payment_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  billing_cycle public.billing_cycle not null,
  amount numeric(10, 2) not null check (amount > 0),
  currency text not null default 'MVR',
  transfer_reference text not null check (char_length(btrim(transfer_reference)) between 2 and 120),
  paid_on date not null,
  receipt_path text check (receipt_path is null or char_length(receipt_path) <= 400),
  notes text check (notes is null or char_length(notes) <= 1000),
  status public.payment_status not null default 'submitted',
  admin_notes text check (admin_notes is null or char_length(admin_notes) <= 1000),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_user_idx on public.payment_submissions (user_id, created_at desc);
create index payments_status_idx on public.payment_submissions (status, created_at);

-- Subscription history (append-only)
create table public.subscription_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  action text not null check (action in (
    'trial_started', 'payment_submitted', 'payment_verified', 'payment_rejected',
    'activated', 'extended', 'suspended', 'reactivated', 'expired'
  )),
  billing_cycle public.billing_cycle,
  amount numeric(10, 2),
  period_start timestamptz,
  period_end timestamptz,
  payment_id uuid references public.payment_submissions (id) on delete set null,
  performed_by uuid references public.profiles (id) on delete set null,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now()
);
create index subscription_records_user_idx on public.subscription_records (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger properties_updated_at before update on public.properties for each row execute function public.set_updated_at();
create trigger rooms_updated_at before update on public.rooms for each row execute function public.set_updated_at();
create trigger guests_updated_at before update on public.guests for each row execute function public.set_updated_at();
create trigger stays_updated_at before update on public.stays for each row execute function public.set_updated_at();
create trigger tasks_updated_at before update on public.housekeeping_tasks for each row execute function public.set_updated_at();
create trigger maintenance_updated_at before update on public.maintenance_records for each row execute function public.set_updated_at();
create trigger subscriptions_updated_at before update on public.subscriptions for each row execute function public.set_updated_at();
create trigger payments_updated_at before update on public.payment_submissions for each row execute function public.set_updated_at();
create trigger app_settings_updated_at before update on public.app_settings for each row execute function public.set_updated_at();
