-- Shutdown villas: a fourth villa designation with its own status and
-- dashboard tile. A shutdown villa is closed off, so it is not counted as Vacant.

alter table public.rooms drop constraint if exists rooms_designation_check;
alter table public.rooms
  add constraint rooms_designation_check check (designation in ('standby', 'show', 'audit', 'shutdown'));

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
    when r.designation = 'shutdown' then 'shutdown_villa'
    when r.designation = 'show' then 'show_villa'
    when r.designation = 'audit' then 'audit_villa'
    when r.designation = 'standby' then 'standby'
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
    where sr.room_id = r.id and sr.status in ('new', 'acknowledged', 'in_progress'))::int as open_requests,
  r.designation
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

create or replace function public.dashboard_summary(p_property_id uuid default null)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with props as (
    select id, timezone, public.local_today(timezone) as today
      from public.properties
     where p_property_id is null or id = p_property_id
  ),
  rooms as (
    select ro.* from public.room_overview ro join props on props.id = ro.property_id
  ),
  arrivals as (
    select s.* from public.stays s join props on props.id = s.property_id
     where s.arrival_date = props.today and s.status in ('reserved', 'checked_in')
  ),
  departures as (
    select s.* from public.stays s join props on props.id = s.property_id
     where (s.status = 'checked_in' and s.expected_checkout_date <= props.today)
        or (s.status = 'checked_out' and (s.actual_checkout_at at time zone props.timezone)::date = props.today)
  ),
  tasks_today as (
    select t.* from public.housekeeping_tasks t join props on props.id = t.property_id
     where (t.scheduled_date = props.today and t.status <> 'cancelled')
        or (t.status in ('pending', 'in_progress') and t.scheduled_date < props.today)
        or (t.status = 'completed' and (t.completed_at at time zone props.timezone)::date = props.today)
  ),
  skipped_today as (
    select t.* from public.housekeeping_tasks t join props on props.id = t.property_id
     where t.skip_reason is not null and (t.skipped_at at time zone props.timezone)::date = props.today
  )
  select jsonb_build_object(
    'total_properties', (select count(*) from props),
    'total_rooms', (select count(*) from rooms),
    'occupied_rooms', (select count(*) from rooms where current_stay_id is not null),
    'available_rooms', (select count(*) from rooms where status in ('available', 'cleaned', 'arrival_today')),
    'vacant_rooms', (select count(*) from rooms where current_stay_id is null and not out_of_service
                       and designation is distinct from 'shutdown'),
    'standby_rooms', (select count(*) from rooms where designation = 'standby' and current_stay_id is null and not out_of_service),
    'show_rooms', (select count(*) from rooms where designation = 'show' and current_stay_id is null and not out_of_service),
    'audit_rooms', (select count(*) from rooms where designation = 'audit' and current_stay_id is null and not out_of_service),
    'shutdown_rooms', (select count(*) from rooms where designation = 'shutdown' and current_stay_id is null and not out_of_service),
    'maintenance_rooms', (select count(*) from rooms where status = 'maintenance'),
    'arrivals_today', (select count(*) from arrivals),
    'arrivals_pending', (select count(*) from arrivals where status = 'reserved'),
    'departures_today', (select count(*) from departures),
    'departures_pending', (select count(*) from departures where status = 'checked_in'),
    'rooms_requiring_cleaning', (select count(*) from rooms where housekeeping_status = 'dirty' and not out_of_service),
    'cleaning_in_progress', (select count(*) from tasks_today where status = 'in_progress'),
    'cleaning_completed_today', (select count(*) from tasks_today where status = 'completed'),
    'tasks_pending', (select count(*) from tasks_today where status = 'pending'),
    'tasks_overdue', (select count(*) from tasks_today t join props on props.id = t.property_id
                       where t.status = 'pending' and t.scheduled_date < props.today),
    'tasks_total_today', (select count(*) from tasks_today),
    'refused_today', (select count(*) from skipped_today where skip_reason = 'refused'),
    'dnd_skipped_today', (select count(*) from skipped_today where skip_reason = 'dnd'),
    'status_breakdown', coalesce((select jsonb_object_agg(status, n) from (
        select status, count(*) as n from rooms group by status) b), '{}'::jsonb)
  );
$$;
