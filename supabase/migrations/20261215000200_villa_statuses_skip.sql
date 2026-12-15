-- =============================================================================
-- Resort villa statuses and skipped cleaning (customer request)
--
-- 1. Villas can be set aside as Standby (STB), Show villa or Audit villa.
--    Out of order (OOO) is the existing out_of_service switch. The dashboard
--    counts Vacant, Standby, Out of order, Show and Audit villas.
-- 2. A cleaning can be skipped because the guest refused service or the villa
--    is on Do Not Disturb. It is kept (status 'cancelled' + skip_reason), never
--    shown as still waiting, and can be reopened if the guest asks later.
-- 3. A check-out clean in a villa with a guest arriving the same day becomes
--    Back to back (BTB) and urgent, automatically.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------
alter table public.rooms
  add column designation text check (designation in ('standby', 'show', 'audit'));

alter table public.housekeeping_tasks
  add column skip_reason text check (skip_reason in ('refused', 'dnd')),
  add column skipped_at timestamptz,
  add constraint tasks_skip_only_when_cancelled check (skip_reason is null or status = 'cancelled');

-- ---------------------------------------------------------------------------
-- Task workflow: skip reasons are recorded by the database with the status change
-- ---------------------------------------------------------------------------
create or replace function public.tasks_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception 'New cleaning tasks must start as pending';
    end if;
    new.started_at := null;
    new.completed_at := null;
    new.cancelled_at := null;
    new.skip_reason := null;
    new.skipped_at := null;
    -- Business rule: a check-out clean with a guest arriving that day is back to back.
    if new.task_type = 'checkout' and exists (
      select 1 from public.stays s
       where s.room_id = new.room_id and s.status = 'reserved' and s.arrival_date = new.scheduled_date
    ) then
      new.task_type := 'back_to_back';
      new.priority := 'urgent';
    end if;
    return new;
  end if;

  if new.status is distinct from old.status then
    if old.status = 'pending' and new.status = 'in_progress' then
      new.started_at := now();
      new.completed_at := null;
    elsif old.status = 'in_progress' and new.status = 'completed' then
      if old.started_at is null then
        raise exception 'Cleaning cannot be completed without a valid start time';
      end if;
      new.started_at := old.started_at;
      new.completed_at := greatest(now(), old.started_at);
    elsif old.status in ('pending', 'in_progress') and new.status = 'cancelled' then
      new.cancelled_at := now();
      new.started_at := old.started_at;
      new.completed_at := null;
      new.skipped_at := case when new.skip_reason is not null then now() end;
    elsif old.status = 'cancelled' and new.status = 'pending' then
      new.started_at := null;
      new.completed_at := null;
      new.cancelled_at := null;
    elsif old.status = 'pending' and new.status = 'completed' then
      raise exception 'Cleaning cannot be completed before it has been started';
    else
      raise exception 'Invalid cleaning status change from % to %', old.status, new.status;
    end if;
    if new.status <> 'cancelled' then
      new.skip_reason := null;
      new.skipped_at := null;
    end if;
  else
    -- Timestamps and the skip reason cannot be edited by hand.
    new.started_at := old.started_at;
    new.completed_at := old.completed_at;
    new.cancelled_at := old.cancelled_at;
    new.skip_reason := old.skip_reason;
    new.skipped_at := old.skipped_at;
  end if;

  if old.status = 'completed' and (new.room_id is distinct from old.room_id or new.scheduled_date is distinct from old.scheduled_date) then
    raise exception 'Completed cleaning tasks cannot be rescheduled';
  end if;
  if old.status = 'in_progress' and new.room_id is distinct from old.room_id then
    raise exception 'The room of a cleaning task in progress cannot be changed';
  end if;
  return new;
end;
$$;

create or replace function public.tasks_after_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_room text;
  v_other_in_progress boolean;
  v_minutes integer;
  v_action text;
  v_message text;
begin
  select room_number into v_room from public.rooms where id = new.room_id;

  if tg_op = 'INSERT' then
    perform public.log_activity('task', new.id, 'task_created',
      'Cleaning task created for room ' || coalesce(v_room, '?') || ' on ' || new.scheduled_date ||
      case when new.task_type = 'back_to_back' then ' (back to back)' else '' end ||
      coalesce(' (assigned to ' || new.assigned_to || ')', ''),
      new.property_id, new.room_id, '{}'::jsonb, new.owner_id);
    return new;
  end if;

  if new.assigned_to is distinct from old.assigned_to and new.assigned_to is not null then
    perform public.log_activity('task', new.id, 'task_assigned',
      'Cleaning of room ' || coalesce(v_room, '?') || ' assigned to ' || new.assigned_to,
      new.property_id, new.room_id, '{}'::jsonb, new.owner_id);
  end if;

  if new.status is distinct from old.status then
    select exists (
      select 1 from public.housekeeping_tasks
       where room_id = new.room_id and status = 'in_progress' and id <> new.id
    ) into v_other_in_progress;

    perform public.mark_system_change(true);
    if new.status = 'in_progress' then
      update public.rooms set housekeeping_status = 'in_progress' where id = new.room_id;
    elsif new.status = 'completed' and not v_other_in_progress then
      update public.rooms set housekeeping_status = 'cleaned' where id = new.room_id;
    elsif new.status = 'cancelled' and old.status = 'in_progress' and not v_other_in_progress then
      update public.rooms set housekeeping_status = 'dirty' where id = new.room_id;
    end if;
    perform public.mark_system_change(false);

    v_minutes := round(coalesce(new.duration_seconds, 0) / 60.0);
    v_action := case
      when new.status = 'in_progress' then 'cleaning_started'
      when new.status = 'completed' then 'cleaning_completed'
      when new.status = 'cancelled' and new.skip_reason = 'refused' then 'cleaning_refused'
      when new.status = 'cancelled' and new.skip_reason = 'dnd' then 'cleaning_dnd'
      when new.status = 'cancelled' then 'cleaning_cancelled'
      else 'cleaning_reopened' end;
    v_message := case v_action
      when 'cleaning_started' then 'Cleaning started in room ' || coalesce(v_room, '?')
      when 'cleaning_completed' then 'Cleaning completed in room ' || coalesce(v_room, '?') || ' (' || v_minutes || ' min)'
      when 'cleaning_refused' then 'Guest refused service in room ' || coalesce(v_room, '?') || coalesce(' (' || new.assigned_to || ')', '')
      when 'cleaning_dnd' then 'Room ' || coalesce(v_room, '?') || ' on Do Not Disturb, service skipped' || coalesce(' (' || new.assigned_to || ')', '')
      when 'cleaning_cancelled' then 'Cleaning cancelled for room ' || coalesce(v_room, '?')
      else 'Cleaning task reopened for room ' || coalesce(v_room, '?') end;
    perform public.log_activity('task', new.id, v_action, v_message,
      new.property_id, new.room_id,
      jsonb_build_object('duration_seconds', new.duration_seconds, 'skip_reason', new.skip_reason), new.owner_id);

    if new.status = 'completed' then
      perform public.notify_owner(new.owner_id, 'cleaning_completed',
        'Room ' || coalesce(v_room, '?') || ' cleaned',
        'Completed in ' || v_minutes || ' min' || coalesce(' by ' || new.assigned_to, '') || '.',
        '/housekeeping/' || new.id, new.property_id, 'cleaning_completed:' || new.id);
    end if;
  end if;
  return new;
end;
$$;

-- A reservation arriving on the day of a waiting check-out clean makes it back to back.
create or replace function public.stays_mark_back_to_back()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'reserved' and (tg_op = 'INSERT'
      or new.arrival_date is distinct from old.arrival_date
      or new.room_id is distinct from old.room_id
      or new.status is distinct from old.status) then
    update public.housekeeping_tasks
       set task_type = 'back_to_back', priority = 'urgent'
     where room_id = new.room_id
       and status = 'pending'
       and task_type = 'checkout'
       and scheduled_date = new.arrival_date;
  end if;
  return new;
end;
$$;
create trigger stays_mark_back_to_back
  after insert or update of arrival_date, room_id, status on public.stays
  for each row execute function public.stays_mark_back_to_back();

-- ---------------------------------------------------------------------------
-- Skip / reopen (owner). RLS applies: invoker functions.
-- ---------------------------------------------------------------------------
create or replace function public.skip_cleaning(p_task_id uuid, p_reason text, p_notes text default null)
returns public.housekeeping_tasks
language plpgsql
set search_path = ''
as $$
declare
  v_task public.housekeeping_tasks;
begin
  if p_reason not in ('refused', 'dnd') then
    raise exception 'Choose Refused or DND';
  end if;
  select * into v_task from public.housekeeping_tasks where id = p_task_id for update;
  if not found then
    raise exception 'Cleaning task not found';
  end if;
  if v_task.status not in ('pending', 'in_progress') then
    raise exception 'Only waiting or started cleanings can be marked Refused or DND';
  end if;
  update public.housekeeping_tasks
     set status = 'cancelled',
         skip_reason = p_reason,
         notes = case when nullif(btrim(coalesce(p_notes, '')), '') is null then notes
                      else left(concat_ws(E'\n', notes, btrim(p_notes)), 2000) end
   where id = p_task_id
  returning * into v_task;
  if p_reason = 'dnd' then
    update public.rooms set dnd = true where id = v_task.room_id and not dnd;
  end if;
  return v_task;
end;
$$;

create or replace function public.reopen_cleaning(p_task_id uuid)
returns public.housekeeping_tasks
language plpgsql
set search_path = ''
as $$
declare
  v_task public.housekeeping_tasks;
begin
  select * into v_task from public.housekeeping_tasks where id = p_task_id for update;
  if not found then
    raise exception 'Cleaning task not found';
  end if;
  if v_task.status <> 'cancelled' then
    raise exception 'Only cancelled, refused or DND cleanings can be reopened';
  end if;
  update public.housekeeping_tasks set status = 'pending' where id = p_task_id returning * into v_task;
  return v_task;
end;
$$;

-- ---------------------------------------------------------------------------
-- Room overview: villa designations take a status of their own (columns appended)
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- Dashboard: Vacant, Standby, Out of order, Show and Audit villas
-- ---------------------------------------------------------------------------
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
    'vacant_rooms', (select count(*) from rooms where current_stay_id is null and not out_of_service),
    'standby_rooms', (select count(*) from rooms where designation = 'standby' and current_stay_id is null and not out_of_service),
    'show_rooms', (select count(*) from rooms where designation = 'show' and current_stay_id is null and not out_of_service),
    'audit_rooms', (select count(*) from rooms where designation = 'audit' and current_stay_id is null and not out_of_service),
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

-- ---------------------------------------------------------------------------
-- Staff app: skip reasons, today's skipped cleanings, Refused / DND / reopen
-- ---------------------------------------------------------------------------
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
               'open_requests', ro.open_requests, 'designation', ro.designation)
             order by ro.property_name, ro.room_number)
        from public.room_overview ro where ro.owner_id = v_owner
    ), '[]'::jsonb),
    'tasks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id, 'room_id', t.room_id, 'room_number', r.room_number, 'property_name', p.name,
               'task_type', t.task_type, 'priority', t.priority, 'status', t.status, 'notes', t.notes,
               'scheduled_date', t.scheduled_date, 'started_at', t.started_at, 'completed_at', t.completed_at,
               'duration_seconds', t.duration_seconds, 'assigned_to_me', t.assigned_user_id = v_me,
               'dnd', r.dnd, 'make_up_requested', r.make_up_requested,
               'skip_reason', t.skip_reason, 'skipped_at', t.skipped_at)
             order by (t.status in ('completed', 'cancelled')), (t.status <> 'in_progress'),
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
           or (t.skip_reason is not null and t.assigned_user_id = v_me
               and (t.skipped_at at time zone p.timezone)::date = public.local_today(p.timezone))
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
  elsif p_action in ('refused', 'dnd') then
    if v_task.status not in ('pending', 'in_progress') then
      raise exception 'Only waiting or started cleanings can be marked Refused or DND' using errcode = 'P0001';
    end if;
    update public.housekeeping_tasks
       set assigned_user_id = v_me,
           status = 'cancelled',
           skip_reason = p_action,
           notes = case when nullif(btrim(coalesce(p_notes, '')), '') is null then notes
                        else left(concat_ws(E'\n', notes, btrim(p_notes)), 2000) end
     where id = p_task_id;
    if p_action = 'dnd' then
      update public.rooms set dnd = true where id = v_task.room_id and not dnd;
    end if;
  elsif p_action = 'reopen' then
    if v_task.skip_reason is null then
      raise exception 'Only Refused or DND cleanings can be reopened here' using errcode = 'P0001';
    end if;
    update public.housekeeping_tasks set status = 'pending' where id = p_task_id;
  else
    raise exception 'Unknown action' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public.skip_cleaning(uuid, text, text) from public, anon;
revoke all on function public.reopen_cleaning(uuid) from public, anon;
revoke all on function public.stays_mark_back_to_back() from public, anon, authenticated;
grant execute on function public.skip_cleaning(uuid, text, text) to authenticated;
grant execute on function public.reopen_cleaning(uuid) to authenticated;
