-- =============================================================================
-- OceanX Housekeeping — team (staff) accounts, guest service requests via QR,
-- room flags (Do Not Disturb / Make Up Room) and VIP guests.
--
-- Security model
--  * Owners keep full RLS-scoped access to their own rows (unchanged).
--  * Staff accounts never get table access to their employer's data. They act
--    only through SECURITY DEFINER functions below, which verify that the caller
--    is an ACTIVE team member and that the employer's subscription is active,
--    and which only expose / change what a housekeeper or technician needs.
--  * Guests (anonymous) can only call the three guest_* functions, which require
--    the room's unguessable request token and are rate limited.
--  * Team membership rows are created only by the server with the service role.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Accounts & team membership
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column account_type text not null default 'owner' check (account_type in ('owner', 'staff')),
  add column notify_service_requests boolean not null default true;

create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'You are not allowed to change account roles' using errcode = '42501';
    end if;
    if new.account_type is distinct from old.account_type then
      raise exception 'You are not allowed to change the account type' using errcode = '42501';
    end if;
    if new.email is distinct from old.email and current_user = 'authenticated' then
      new.email := old.email;
    end if;
  end if;
  return new;
end;
$$;

create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  role text not null default 'housekeeping' check (role in ('housekeeping', 'maintenance', 'supervisor')),
  phone text check (phone is null or char_length(phone) <= 40),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (owner_id <> user_id)
);
create index team_members_owner_idx on public.team_members (owner_id);
create trigger team_members_updated_at before update on public.team_members
  for each row execute function public.set_updated_at();

alter table public.team_members enable row level security;
create policy "team: owner reads" on public.team_members for select to authenticated
  using (owner_id = (select auth.uid()) or user_id = (select auth.uid()));
create policy "team: owner updates" on public.team_members for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "team: owner removes" on public.team_members for delete to authenticated
  using (owner_id = (select auth.uid()));
-- Owners may only change these columns; membership itself is created server-side.
revoke insert, update on public.team_members from authenticated, anon;
grant update (display_name, role, phone, active) on public.team_members to authenticated;
grant select, delete on public.team_members to authenticated;

-- The employer of the calling user, if they are an active team member.
create or replace function public.staff_employer()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select owner_id from public.team_members where user_id = (select auth.uid()) and active;
$$;

-- Whether an owner's subscription currently grants access (trial or paid).
create or replace function public.has_service_access(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select public.subscription_effective_status(s) in ('trialing', 'active')
      from public.subscriptions s where s.user_id = p_owner
  ), false);
$$;

revoke all on function public.staff_employer() from public, anon;
revoke all on function public.has_service_access(uuid) from public, anon;
grant execute on function public.staff_employer() to authenticated;
grant execute on function public.has_service_access(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Room flags, QR token, VIP guests, staff assignment of cleaning tasks
-- ---------------------------------------------------------------------------
alter table public.rooms
  add column dnd boolean not null default false,
  add column make_up_requested boolean not null default false,
  add column flags_updated_at timestamptz,
  add column request_token text not null unique
    default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

alter table public.guests add column vip boolean not null default false;

alter table public.housekeeping_tasks
  add column assigned_user_id uuid references public.profiles (id) on delete set null;
create index tasks_assigned_user_idx on public.housekeeping_tasks (assigned_user_id) where assigned_user_id is not null;

-- Assignee must belong to the task owner's team; keep the display name in sync.
create or replace function public.sync_team_assignee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if new.assigned_user_id is not null then
    select display_name into v_name from public.team_members
     where owner_id = new.owner_id and user_id = new.assigned_user_id;
    if v_name is null then
      raise exception 'That staff member is not part of your team' using errcode = '23514';
    end if;
    if tg_table_name = 'housekeeping_tasks' then
      new.assigned_to := v_name;
    else
      new.assigned_name := v_name;
    end if;
  end if;
  return new;
end;
$$;

create trigger tasks_sync_assignee
  before insert or update of assigned_user_id on public.housekeeping_tasks
  for each row execute function public.sync_team_assignee();

-- Flags: DND and Make Up Room are mutually exclusive; track when they changed.
create or replace function public.rooms_flags_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.dnd and not old.dnd then
    new.make_up_requested := false;
  elsif new.make_up_requested and not old.make_up_requested then
    new.dnd := false;
  end if;
  if new.dnd is distinct from old.dnd or new.make_up_requested is distinct from old.make_up_requested then
    new.flags_updated_at := now();
  end if;
  return new;
end;
$$;
create trigger rooms_flags_before_update
  before update of dnd, make_up_requested on public.rooms
  for each row execute function public.rooms_flags_before_update();

-- Check-out clears DND / Make Up Room; a completed cleaning clears Make Up Room.
create or replace function public.stays_clear_room_flags()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'checked_out' and old.status is distinct from 'checked_out' then
    update public.rooms set dnd = false, make_up_requested = false
     where id = new.room_id and (dnd or make_up_requested);
  end if;
  return new;
end;
$$;
create trigger stays_clear_room_flags
  after update of status on public.stays
  for each row execute function public.stays_clear_room_flags();

create or replace function public.tasks_clear_make_up()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    update public.rooms set make_up_requested = false where id = new.room_id and make_up_requested;
  end if;
  return new;
end;
$$;
create trigger tasks_clear_make_up
  after update of status on public.housekeeping_tasks
  for each row execute function public.tasks_clear_make_up();

-- ---------------------------------------------------------------------------
-- Guest service requests
-- ---------------------------------------------------------------------------
create type public.request_status as enum ('new', 'acknowledged', 'in_progress', 'completed', 'cancelled');

create table public.service_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  property_id uuid not null,
  room_id uuid not null,
  category text not null check (category in ('make_up_room', 'towels', 'amenities', 'water', 'laundry', 'maintenance', 'other')),
  details text check (details is null or char_length(details) <= 500),
  guest_name text check (guest_name is null or char_length(guest_name) <= 80),
  source text not null default 'owner' check (source in ('guest', 'staff', 'owner')),
  priority public.task_priority not null default 'normal',
  status public.request_status not null default 'new',
  assigned_user_id uuid references public.profiles (id) on delete set null,
  assigned_name text check (assigned_name is null or char_length(assigned_name) <= 120),
  resolution_notes text check (resolution_notes is null or char_length(resolution_notes) <= 1000),
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  updated_at timestamptz not null default now(),
  response_seconds integer generated always as (
    case when acknowledged_at is not null then floor(extract(epoch from (acknowledged_at - created_at)))::integer end
  ) stored,
  completion_seconds integer generated always as (
    case when completed_at is not null then floor(extract(epoch from (completed_at - created_at)))::integer end
  ) stored,
  foreign key (property_id, owner_id) references public.properties (id, owner_id) on delete cascade,
  foreign key (room_id, owner_id) references public.rooms (id, owner_id) on delete cascade,
  foreign key (room_id, property_id) references public.rooms (id, property_id) on delete cascade
);
create index service_requests_owner_idx on public.service_requests (owner_id, created_at desc);
create index service_requests_open_idx on public.service_requests (owner_id, status) where status in ('new', 'acknowledged', 'in_progress');
create index service_requests_room_idx on public.service_requests (room_id, created_at desc);
create trigger service_requests_updated_at before update on public.service_requests
  for each row execute function public.set_updated_at();

create trigger service_requests_sync_assignee
  before insert or update of assigned_user_id on public.service_requests
  for each row execute function public.sync_team_assignee();

-- Server-side timestamps and a strict status workflow.
create or replace function public.service_requests_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.status := 'new';
    new.created_at := now();
    new.acknowledged_at := null;
    new.started_at := null;
    new.completed_at := null;
    new.cancelled_at := null;
    return new;
  end if;

  new.created_at := old.created_at;
  if new.status is distinct from old.status then
    if not (
      (old.status = 'new' and new.status in ('acknowledged', 'in_progress', 'completed', 'cancelled')) or
      (old.status = 'acknowledged' and new.status in ('in_progress', 'completed', 'cancelled')) or
      (old.status = 'in_progress' and new.status in ('completed', 'cancelled'))
    ) then
      raise exception 'Invalid request status change from % to %', old.status, new.status;
    end if;
    new.acknowledged_at := case when new.status = 'cancelled' then old.acknowledged_at else coalesce(old.acknowledged_at, now()) end;
    new.started_at := case when new.status in ('in_progress', 'completed') then coalesce(old.started_at, case when new.status = 'in_progress' then now() end) else old.started_at end;
    new.completed_at := case when new.status = 'completed' then now() else null end;
    new.cancelled_at := case when new.status = 'cancelled' then now() else null end;
  else
    new.acknowledged_at := old.acknowledged_at;
    new.started_at := old.started_at;
    new.completed_at := old.completed_at;
    new.cancelled_at := old.cancelled_at;
  end if;
  return new;
end;
$$;
create trigger service_requests_before_write
  before insert or update on public.service_requests
  for each row execute function public.service_requests_before_write();

-- Labels used in notifications and activity history.
create or replace function public.request_category_label(p_category text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_category
    when 'make_up_room' then 'Make up room'
    when 'towels' then 'Fresh towels'
    when 'amenities' then 'Toiletries & amenities'
    when 'water' then 'Drinking water'
    when 'laundry' then 'Laundry pickup'
    when 'maintenance' then 'Something needs fixing'
    else 'Other request'
  end;
$$;

alter table public.activity_log drop constraint activity_log_entity_type_check;
alter table public.activity_log add constraint activity_log_entity_type_check
  check (entity_type in ('property', 'room', 'guest', 'stay', 'task', 'maintenance', 'request', 'team'));

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'arrival', 'departure', 'cleaning_required', 'pending_tasks', 'task_overdue', 'cleaning_completed', 'subscription', 'service_request'
));

create or replace function public.notify_owner(
  p_owner_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_link text,
  p_property_id uuid,
  p_dedupe_key text
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_enabled boolean;
begin
  select case p_type
           when 'arrival' then notify_arrivals
           when 'departure' then notify_departures
           when 'cleaning_required' then notify_cleaning_required
           when 'pending_tasks' then notify_pending_tasks
           when 'task_overdue' then notify_overdue_tasks
           when 'cleaning_completed' then notify_cleaning_completed
           when 'service_request' then notify_service_requests
           else true
         end
    into v_enabled
    from public.profiles where id = p_owner_id;

  if coalesce(v_enabled, false) then
    insert into public.notifications (owner_id, property_id, type, title, body, link, dedupe_key)
    values (p_owner_id, p_property_id, p_type, left(p_title, 160), left(p_body, 500), p_link, p_dedupe_key)
    on conflict (owner_id, dedupe_key) do nothing;
  end if;
end;
$$;

create or replace function public.service_requests_after_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_room text;
  v_label text := public.request_category_label(new.category);
begin
  select room_number into v_room from public.rooms where id = new.room_id;

  if tg_op = 'INSERT' then
    perform public.log_activity('request', new.id, 'request_created',
      v_label || ' requested for room ' || coalesce(v_room, '?') ||
      case new.source when 'guest' then ' by the guest' when 'staff' then ' by staff' else '' end ||
      coalesce(' — ' || left(new.details, 200), ''),
      new.property_id, new.room_id, '{}'::jsonb, new.owner_id);
    if new.source <> 'owner' then
      perform public.notify_owner(new.owner_id, 'service_request',
        'Room ' || coalesce(v_room, '?') || ': ' || v_label,
        coalesce(new.details, case new.source when 'guest' then 'New guest request' else 'New staff request' end),
        '/requests', new.property_id, 'request:' || new.id);
    end if;
    if new.category = 'make_up_room' then
      update public.rooms set make_up_requested = true where id = new.room_id and not make_up_requested;
    end if;
    return new;
  end if;

  if new.status is distinct from old.status then
    perform public.log_activity('request', new.id, 'request_' || new.status,
      v_label || ' (room ' || coalesce(v_room, '?') || ') ' ||
      case new.status
        when 'acknowledged' then 'accepted'
        when 'in_progress' then 'started'
        when 'completed' then 'completed'
        when 'cancelled' then 'cancelled'
        else new.status::text
      end || coalesce(' by ' || new.assigned_name, ''),
      new.property_id, new.room_id, '{}'::jsonb, new.owner_id);
    if new.category = 'make_up_room' and new.status = 'completed' then
      update public.rooms set make_up_requested = false where id = new.room_id and make_up_requested;
    end if;
  end if;
  return new;
end;
$$;
create trigger service_requests_after_write
  after insert or update on public.service_requests
  for each row execute function public.service_requests_after_write();

alter table public.service_requests enable row level security;
create policy "service_requests: read own" on public.service_requests for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "service_requests: insert own" on public.service_requests for insert to authenticated
  with check (owner_id = (select auth.uid()) and source = 'owner');
create policy "service_requests: update own" on public.service_requests for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "service_requests: delete own" on public.service_requests for delete to authenticated
  using (owner_id = (select auth.uid()));
revoke all on public.service_requests from anon;

-- Room overview gains flags and VIP information (columns appended).
create or replace view public.room_overview
with (security_invoker = true) as
select
  r.id,
  r.owner_id,
  r.property_id,
  p.name as property_name,
  p.timezone,
  r.room_number,
  r.name,
  r.room_type,
  r.capacity,
  r.description,
  r.notes,
  r.maintenance_notes,
  r.out_of_service,
  r.housekeeping_status,
  r.housekeeping_updated_at,
  r.created_at,
  t.today as local_today,
  cs.id as current_stay_id,
  cs.guest_id as current_guest_id,
  cg.full_name as current_guest_name,
  cs.arrival_date as current_arrival_date,
  cs.expected_checkout_date as current_expected_checkout,
  cs.checked_in_at as current_checked_in_at,
  ns.id as next_stay_id,
  ns.guest_id as next_guest_id,
  ng.full_name as next_guest_name,
  ns.arrival_date as next_arrival_date,
  ns.expected_checkout_date as next_expected_checkout,
  case
    when r.out_of_service then 'maintenance'
    when r.housekeeping_status = 'in_progress' then 'cleaning_in_progress'
    when cs.id is not null and cs.expected_checkout_date <= t.today then 'departure_today'
    when cs.id is not null then 'occupied'
    when r.housekeeping_status = 'dirty' then 'cleaning_required'
    when ns.arrival_date = t.today then 'arrival_today'
    when r.housekeeping_status = 'cleaned'
         and (r.housekeeping_updated_at at time zone p.timezone)::date = t.today then 'cleaned'
    else 'available'
  end as status,
  (cs.id is not null and cs.expected_checkout_date < t.today) as is_overstay,
  r.dnd,
  r.make_up_requested,
  coalesce(cg.vip, false) as current_guest_vip,
  coalesce(ng.vip, false) as next_guest_vip,
  (select count(*) from public.service_requests sr
    where sr.room_id = r.id and sr.status in ('new', 'acknowledged', 'in_progress'))::int as open_requests
from public.rooms r
join public.properties p on p.id = r.property_id
cross join lateral (select public.local_today(p.timezone) as today) t
left join lateral (
  select s.* from public.stays s
   where s.room_id = r.id and s.status = 'checked_in'
   limit 1
) cs on true
left join public.guests cg on cg.id = cs.guest_id
left join lateral (
  select s.* from public.stays s
   where s.room_id = r.id and s.status = 'reserved' and s.expected_checkout_date > t.today
   order by s.arrival_date
   limit 1
) ns on true
left join public.guests ng on ng.id = ns.guest_id;

-- ---------------------------------------------------------------------------
-- Guest functions (anonymous, via the room's QR code)
-- ---------------------------------------------------------------------------
create or replace function public.guest_room_info(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_room public.rooms;
  v_prop public.properties;
begin
  if p_token is null or char_length(p_token) <> 64 then
    return null;
  end if;
  select * into v_room from public.rooms where request_token = p_token;
  if v_room.id is null then
    return null;
  end if;
  select * into v_prop from public.properties where id = v_room.property_id;
  return jsonb_build_object(
    'property_name', v_prop.name,
    'contact_number', v_prop.contact_number,
    'room_number', v_room.room_number,
    'dnd', v_room.dnd,
    'make_up_requested', v_room.make_up_requested,
    'available', public.has_service_access(v_room.owner_id) and not v_room.out_of_service,
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object('id', sr.id, 'category', sr.category, 'status', sr.status, 'created_at', sr.created_at)
                       order by sr.created_at desc)
        from public.service_requests sr
       where sr.room_id = v_room.id and sr.source = 'guest' and sr.created_at > now() - interval '24 hours'
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.submit_guest_request(
  p_token text,
  p_category text,
  p_details text default null,
  p_guest_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.rooms;
  v_id uuid;
begin
  if p_token is null or char_length(p_token) <> 64 then
    raise exception 'This QR code is not valid' using errcode = 'P0001';
  end if;
  select * into v_room from public.rooms where request_token = p_token;
  if v_room.id is null then
    raise exception 'This QR code is not valid' using errcode = 'P0001';
  end if;
  if not public.has_service_access(v_room.owner_id) then
    raise exception 'Requests are not available right now. Please contact reception.' using errcode = 'P0001';
  end if;
  if p_category not in ('make_up_room', 'towels', 'amenities', 'water', 'laundry', 'maintenance', 'other') then
    raise exception 'Unknown request type' using errcode = 'P0001';
  end if;
  if p_category = 'other' and nullif(btrim(coalesce(p_details, '')), '') is null then
    raise exception 'Please tell us what you need' using errcode = 'P0001';
  end if;
  if (select count(*) from public.service_requests
       where room_id = v_room.id and source = 'guest' and status in ('new', 'acknowledged', 'in_progress')) >= 6 then
    raise exception 'You already have several open requests. Our team will be with you shortly.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.service_requests
       where room_id = v_room.id and source = 'guest' and created_at > now() - interval '10 minutes') >= 4 then
    raise exception 'Please wait a few minutes before sending another request.' using errcode = 'P0001';
  end if;

  insert into public.service_requests (owner_id, property_id, room_id, category, details, guest_name, source,
                                       priority)
  values (v_room.owner_id, v_room.property_id, v_room.id, p_category,
          nullif(left(btrim(coalesce(p_details, '')), 500), ''),
          nullif(left(btrim(coalesce(p_guest_name, '')), 80), ''),
          'guest', case when p_category = 'maintenance' then 'high'::public.task_priority else 'normal'::public.task_priority end)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.guest_set_flag(p_token text, p_flag text, p_value boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.rooms;
begin
  if p_token is null or char_length(p_token) <> 64 then
    raise exception 'This QR code is not valid' using errcode = 'P0001';
  end if;
  select * into v_room from public.rooms where request_token = p_token;
  if v_room.id is null then
    raise exception 'This QR code is not valid' using errcode = 'P0001';
  end if;
  if not public.has_service_access(v_room.owner_id) then
    raise exception 'Not available right now. Please contact reception.' using errcode = 'P0001';
  end if;
  if p_flag = 'dnd' then
    update public.rooms set dnd = coalesce(p_value, false) where id = v_room.id;
  elsif p_flag = 'make_up_room' then
    update public.rooms set make_up_requested = coalesce(p_value, false) where id = v_room.id;
  else
    raise exception 'Unknown option' using errcode = 'P0001';
  end if;
  perform public.log_activity('room', v_room.id, 'guest_flag',
    'Guest ' || case when coalesce(p_value, false) then 'turned on ' else 'turned off ' end ||
    case p_flag when 'dnd' then 'Do Not Disturb' else 'Make Up Room' end || ' for room ' || v_room.room_number,
    v_room.property_id, v_room.id, '{}'::jsonb, v_room.owner_id);
  return public.guest_room_info(p_token);
end;
$$;

revoke all on function public.guest_room_info(text) from public;
revoke all on function public.submit_guest_request(text, text, text, text) from public;
revoke all on function public.guest_set_flag(text, text, boolean) from public;
grant execute on function public.guest_room_info(text) to anon, authenticated;
grant execute on function public.submit_guest_request(text, text, text, text) to anon, authenticated;
grant execute on function public.guest_set_flag(text, text, boolean) to anon, authenticated;

-- Owners can issue a new QR token if a code was shared too widely.
create or replace function public.regenerate_room_token(p_room_id uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  update public.rooms set request_token = v_token where id = p_room_id and owner_id = (select auth.uid());
  if not found then
    raise exception 'Room not found' using errcode = 'P0002';
  end if;
  return v_token;
end;
$$;
revoke all on function public.regenerate_room_token(uuid) from public, anon;
grant execute on function public.regenerate_room_token(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Staff functions
-- ---------------------------------------------------------------------------
create or replace function public.staff_require()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_owner uuid := public.staff_employer();
begin
  if v_owner is null then
    raise exception 'Your staff access is not active. Please contact your manager.' using errcode = '42501';
  end if;
  if not public.has_service_access(v_owner) then
    raise exception 'Your hotel''s OceanX subscription is not active. Please contact your manager.' using errcode = '42501';
  end if;
  return v_owner;
end;
$$;

-- Everything the staff app shows, in one call.
create or replace function public.staff_home()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_owner uuid;
  v_member public.team_members;
  v_business text;
begin
  select * into v_member from public.team_members where user_id = v_me;
  if v_member.id is null then
    raise exception 'This account is not a staff account' using errcode = '42501';
  end if;
  select coalesce(nullif(company_name, ''), full_name) into v_business from public.profiles where id = v_member.owner_id;
  if not v_member.active or not public.has_service_access(v_member.owner_id) then
    return jsonb_build_object(
      'member', jsonb_build_object('name', v_member.display_name, 'role', v_member.role, 'active', v_member.active),
      'business', v_business,
      'blocked', case when not v_member.active then 'inactive' else 'subscription' end);
  end if;
  v_owner := v_member.owner_id;

  return jsonb_build_object(
    'member', jsonb_build_object('name', v_member.display_name, 'role', v_member.role, 'active', true),
    'business', v_business,
    'blocked', null,
    'rooms', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', ro.id, 'property_name', ro.property_name, 'room_number', ro.room_number, 'room_type', ro.room_type,
               'status', ro.status, 'dnd', ro.dnd, 'make_up_requested', ro.make_up_requested,
               'vip', ro.current_guest_vip or (ro.status = 'arrival_today' and ro.next_guest_vip),
               'open_requests', ro.open_requests)
             order by ro.property_name, ro.room_number)
        from public.room_overview ro where ro.owner_id = v_owner
    ), '[]'::jsonb),
    'tasks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id, 'room_id', t.room_id, 'room_number', r.room_number, 'property_name', p.name,
               'task_type', t.task_type, 'priority', t.priority, 'status', t.status, 'notes', t.notes,
               'scheduled_date', t.scheduled_date, 'started_at', t.started_at, 'completed_at', t.completed_at,
               'duration_seconds', t.duration_seconds, 'assigned_to_me', t.assigned_user_id = v_me,
               'dnd', r.dnd, 'make_up_requested', r.make_up_requested)
             order by (t.status = 'completed'), (t.status <> 'in_progress'),
                      case t.priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end,
                      t.scheduled_date, r.room_number)
        from public.housekeeping_tasks t
        join public.rooms r on r.id = t.room_id
        join public.properties p on p.id = t.property_id
       where t.owner_id = v_owner
         and (t.assigned_user_id = v_me or t.assigned_user_id is null)
         and (
           (t.status in ('pending', 'in_progress') and t.scheduled_date <= public.local_today(p.timezone))
           or (t.status = 'completed' and t.assigned_user_id = v_me
               and (t.completed_at at time zone p.timezone)::date = public.local_today(p.timezone))
         )
    ), '[]'::jsonb),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', sr.id, 'room_id', sr.room_id, 'room_number', r.room_number, 'property_name', p.name,
               'category', sr.category, 'details', sr.details, 'guest_name', sr.guest_name, 'source', sr.source,
               'priority', sr.priority, 'status', sr.status, 'created_at', sr.created_at,
               'assigned_name', sr.assigned_name, 'assigned_to_me', sr.assigned_user_id = v_me)
             order by (sr.status = 'completed'),
                      case sr.priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end,
                      sr.created_at)
        from public.service_requests sr
        join public.rooms r on r.id = sr.room_id
        join public.properties p on p.id = sr.property_id
       where sr.owner_id = v_owner
         and (
           sr.status in ('new', 'acknowledged', 'in_progress')
           or (sr.status = 'completed' and sr.assigned_user_id = v_me
               and (sr.completed_at at time zone p.timezone)::date = public.local_today(p.timezone))
         )
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.staff_task_action(p_task_id uuid, p_action text, p_notes text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := public.staff_require();
  v_me uuid := (select auth.uid());
  v_task public.housekeeping_tasks;
begin
  select * into v_task from public.housekeeping_tasks where id = p_task_id and owner_id = v_owner for update;
  if v_task.id is null then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;
  if v_task.assigned_user_id is not null and v_task.assigned_user_id <> v_me then
    raise exception 'This task is assigned to someone else' using errcode = '42501';
  end if;

  if p_action = 'claim' then
    update public.housekeeping_tasks set assigned_user_id = v_me where id = p_task_id;
  elsif p_action = 'start' then
    if v_task.status <> 'pending' then
      raise exception 'Only waiting tasks can be started' using errcode = 'P0001';
    end if;
    update public.housekeeping_tasks set assigned_user_id = v_me, status = 'in_progress' where id = p_task_id;
  elsif p_action = 'complete' then
    if v_task.status <> 'in_progress' then
      raise exception 'Start the cleaning before completing it' using errcode = 'P0001';
    end if;
    update public.housekeeping_tasks
       set status = 'completed',
           notes = case when nullif(btrim(coalesce(p_notes, '')), '') is null then notes
                        else left(concat_ws(E'\n', notes, btrim(p_notes)), 2000) end
     where id = p_task_id;
  else
    raise exception 'Unknown action' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.staff_request_action(p_request_id uuid, p_action text, p_notes text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := public.staff_require();
  v_me uuid := (select auth.uid());
  v_req public.service_requests;
begin
  select * into v_req from public.service_requests where id = p_request_id and owner_id = v_owner for update;
  if v_req.id is null then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if v_req.assigned_user_id is not null and v_req.assigned_user_id <> v_me then
    raise exception 'Another team member is handling this request' using errcode = '42501';
  end if;
  if p_action = 'accept' then
    update public.service_requests set assigned_user_id = v_me,
           status = case when status = 'new' then 'acknowledged'::public.request_status else status end
     where id = p_request_id;
  elsif p_action = 'start' then
    update public.service_requests set assigned_user_id = v_me, status = 'in_progress' where id = p_request_id;
  elsif p_action = 'complete' then
    update public.service_requests set assigned_user_id = v_me, status = 'completed',
           resolution_notes = nullif(left(btrim(coalesce(p_notes, '')), 1000), '')
     where id = p_request_id;
  else
    raise exception 'Unknown action' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.staff_set_room_flag(p_room_id uuid, p_flag text, p_value boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := public.staff_require();
  v_room public.rooms;
  v_name text;
begin
  select * into v_room from public.rooms where id = p_room_id and owner_id = v_owner;
  if v_room.id is null then
    raise exception 'Room not found' using errcode = 'P0002';
  end if;
  if p_flag = 'dnd' then
    update public.rooms set dnd = coalesce(p_value, false) where id = p_room_id;
  elsif p_flag = 'make_up_room' then
    update public.rooms set make_up_requested = coalesce(p_value, false) where id = p_room_id;
  else
    raise exception 'Unknown option' using errcode = 'P0001';
  end if;
  select display_name into v_name from public.team_members where user_id = (select auth.uid());
  perform public.log_activity('room', p_room_id, 'staff_flag',
    coalesce(v_name, 'Staff') || case when coalesce(p_value, false) then ' turned on ' else ' turned off ' end ||
    case p_flag when 'dnd' then 'Do Not Disturb' else 'Make Up Room' end || ' for room ' || v_room.room_number,
    v_room.property_id, p_room_id, '{}'::jsonb, v_owner);
end;
$$;

-- Staff report a problem in a room: logged as maintenance and as a request.
create or replace function public.staff_report_issue(p_room_id uuid, p_title text, p_details text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := public.staff_require();
  v_room public.rooms;
begin
  if nullif(btrim(coalesce(p_title, '')), '') is null then
    raise exception 'Describe the problem' using errcode = 'P0001';
  end if;
  select * into v_room from public.rooms where id = p_room_id and owner_id = v_owner;
  if v_room.id is null then
    raise exception 'Room not found' using errcode = 'P0002';
  end if;
  insert into public.maintenance_records (owner_id, property_id, room_id, title, description, priority)
  values (v_owner, v_room.property_id, v_room.id, left(btrim(p_title), 160),
          nullif(left(btrim(coalesce(p_details, '')), 4000), ''), 'normal');
  insert into public.service_requests (owner_id, property_id, room_id, category, details, source)
  values (v_owner, v_room.property_id, v_room.id, 'maintenance',
          left(btrim(p_title) || coalesce(': ' || nullif(btrim(coalesce(p_details, '')), ''), ''), 500), 'staff');
end;
$$;

revoke all on function public.staff_require() from public, anon;
revoke all on function public.staff_home() from public, anon;
revoke all on function public.staff_task_action(uuid, text, text) from public, anon;
revoke all on function public.staff_request_action(uuid, text, text) from public, anon;
revoke all on function public.staff_set_room_flag(uuid, text, boolean) from public, anon;
revoke all on function public.staff_report_issue(uuid, text, text) from public, anon;
grant execute on function public.staff_home() to authenticated;
grant execute on function public.staff_task_action(uuid, text, text) to authenticated;
grant execute on function public.staff_request_action(uuid, text, text) to authenticated;
grant execute on function public.staff_set_room_flag(uuid, text, boolean) to authenticated;
grant execute on function public.staff_report_issue(uuid, text, text) to authenticated;


-- New sign-ups: staff accounts get a profile only (no trial subscription).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trial smallint;
  v_tz text;
begin
  v_tz := coalesce(new.raw_user_meta_data ->> 'timezone', 'Indian/Maldives');
  if not public.is_valid_timezone(v_tz) then
    v_tz := 'Indian/Maldives';
  end if;

  -- Staff accounts are created by the server (service role) with app_metadata,
  -- which users cannot set themselves. They get no subscription of their own.
  if coalesce(new.raw_app_meta_data ->> 'account_type', '') = 'staff' then
    insert into public.profiles (id, email, full_name, timezone, account_type)
    values (new.id, coalesce(new.email, ''), left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), v_tz, 'staff')
    on conflict (id) do nothing;
    return new;
  end if;

  insert into public.profiles (id, email, full_name, company_name, timezone)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
    nullif(left(coalesce(new.raw_user_meta_data ->> 'company_name', ''), 120), ''),
    v_tz
  )
  on conflict (id) do nothing;

  select trial_days into v_trial from public.app_settings where id;
  v_trial := coalesce(v_trial, 0);

  if v_trial > 0 then
    insert into public.subscriptions (user_id, status, trial_ends_at)
    values (new.id, 'trialing', now() + make_interval(days => v_trial))
    on conflict (user_id) do nothing;
    insert into public.subscription_records (user_id, action, period_start, period_end, notes)
    values (new.id, 'trial_started', now(), now() + make_interval(days => v_trial), v_trial || '-day free trial');
  else
    insert into public.subscriptions (user_id, status) values (new.id, 'pending_payment')
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;

-- Staff accounts are not customers: keep them out of admin counts and lists.
create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'total_users', (select count(*) from public.profiles where account_type = 'owner'),
    'new_users_30d', (select count(*) from public.profiles where account_type = 'owner' and created_at > now() - interval '30 days'),
    'total_properties', (select count(*) from public.properties),
    'total_rooms', (select count(*) from public.rooms),
    'active_subscriptions', (select count(*) from public.subscriptions s where public.subscription_effective_status(s) = 'active'),
    'trialing', (select count(*) from public.subscriptions s where public.subscription_effective_status(s) = 'trialing'),
    'expired', (select count(*) from public.subscriptions s where public.subscription_effective_status(s) = 'expired'),
    'suspended', (select count(*) from public.subscriptions s where s.status = 'suspended'),
    'pending_payments', (select count(*) from public.payment_submissions where status = 'submitted'),
    'verified_revenue', (select coalesce(sum(amount), 0) from public.payment_submissions where status = 'verified'),
    'revenue_30d', (select coalesce(sum(amount), 0) from public.payment_submissions
                     where status = 'verified' and reviewed_at > now() - interval '30 days')
  );
end;
$$;

create or replace function public.admin_list_users(p_search text default null)
returns table (
  id uuid,
  email text,
  full_name text,
  company_name text,
  phone text,
  role public.user_role,
  created_at timestamptz,
  property_count bigint,
  room_count bigint,
  subscription_status public.subscription_status,
  effective_status text,
  billing_cycle public.billing_cycle,
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  pending_payments bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return query
  select p.id, p.email, p.full_name, p.company_name, p.phone, p.role, p.created_at,
         (select count(*) from public.properties pr where pr.owner_id = p.id),
         (select count(*) from public.rooms r where r.owner_id = p.id),
         s.status, public.subscription_effective_status(s), s.billing_cycle, s.trial_ends_at, s.current_period_end,
         (select count(*) from public.payment_submissions ps where ps.user_id = p.id and ps.status = 'submitted')
    from public.profiles p
    left join public.subscriptions s on s.user_id = p.id
   where p.account_type = 'owner'
     and (p_search is null or p_search = ''
      or p.email ilike '%' || p_search || '%'
      or p.full_name ilike '%' || p_search || '%'
      or coalesce(p.company_name, '') ilike '%' || p_search || '%')
   order by p.created_at desc;
end;
$$;
