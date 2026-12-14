-- =============================================================================
-- OceanX Housekeeping — business rules, workflows and derived data
-- All workflow functions are SECURITY INVOKER: they run with the caller's
-- privileges so Row Level Security continues to isolate each customer.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------
create or replace function public.local_today(tz text)
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone coalesce(tz, 'UTC'))::date;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.role = 'admin' from public.profiles p where p.id = (select auth.uid())),
    false
  );
$$;

create or replace function public.log_activity(
  p_entity_type text,
  p_entity_id uuid,
  p_action text,
  p_message text,
  p_property_id uuid default null,
  p_room_id uuid default null,
  p_metadata jsonb default '{}'::jsonb,
  p_owner_id uuid default null
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into public.activity_log (owner_id, property_id, room_id, entity_type, entity_id, action, message, metadata)
  values (
    coalesce(p_owner_id, (select auth.uid())),
    p_property_id, p_room_id, p_entity_type, p_entity_id, p_action, left(p_message, 500),
    coalesce(p_metadata, '{}'::jsonb)
  );
end;
$$;

-- Notify only when the owner has the preference enabled.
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

-- Marks the current transaction as performing a system (workflow) change to a
-- room's housekeeping status, so the room trigger does not log it as a manual override.
create or replace function public.mark_system_change(p_on boolean)
returns void
language sql
set search_path = ''
as $$
  select set_config('oceanx.system_change', case when p_on then 'on' else 'off' end, true);
$$;

-- ---------------------------------------------------------------------------
-- New user bootstrap: profile + trial subscription
-- ---------------------------------------------------------------------------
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

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profile email in sync with auth email changes.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = coalesce(new.email, '') where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- Users may never change their own role (or email, which mirrors auth).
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
    if new.email is distinct from old.email and current_user = 'authenticated' then
      new.email := old.email;
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_protect_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- ---------------------------------------------------------------------------
-- Rooms: housekeeping status bookkeeping + manual override history
-- ---------------------------------------------------------------------------
create or replace function public.rooms_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.housekeeping_status is distinct from old.housekeeping_status then
    new.housekeeping_updated_at := now();
  end if;
  return new;
end;
$$;

create trigger rooms_before_update
  before update on public.rooms
  for each row execute function public.rooms_before_update();

create or replace function public.rooms_after_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_activity('room', new.id, 'room_created', 'Room ' || new.room_number || ' created',
      new.property_id, new.id, '{}'::jsonb, new.owner_id);
    return new;
  end if;

  if new.housekeeping_status is distinct from old.housekeeping_status
     and coalesce(current_setting('oceanx.system_change', true), 'off') <> 'on' then
    perform public.log_activity('room', new.id, 'status_override',
      'Housekeeping status manually changed from ' || old.housekeeping_status || ' to ' || new.housekeeping_status,
      new.property_id, new.id,
      jsonb_build_object('from', old.housekeeping_status, 'to', new.housekeeping_status), new.owner_id);
  end if;

  if new.out_of_service is distinct from old.out_of_service then
    perform public.log_activity('room', new.id,
      case when new.out_of_service then 'maintenance_on' else 'maintenance_off' end,
      case when new.out_of_service then 'Room taken out of service for maintenance'
           else 'Room returned to service' end,
      new.property_id, new.id, '{}'::jsonb, new.owner_id);
  end if;
  return new;
end;
$$;

create trigger rooms_after_change
  after insert or update on public.rooms
  for each row execute function public.rooms_after_change();

-- Authorized manual override (business rule 5). Reason is mandatory.
create or replace function public.override_room_status(
  p_room_id uuid,
  p_status public.housekeeping_state,
  p_reason text
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_room public.rooms;
begin
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'A reason is required to override the room status';
  end if;
  if p_status = 'in_progress' then
    raise exception 'Start a cleaning task to mark a room as cleaning in progress';
  end if;

  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'Room not found';
  end if;
  if exists (select 1 from public.housekeeping_tasks where room_id = p_room_id and status = 'in_progress') then
    raise exception 'This room has a cleaning task in progress. Complete or cancel it first.';
  end if;

  perform public.mark_system_change(true);
  update public.rooms set housekeeping_status = p_status where id = p_room_id;
  perform public.mark_system_change(false);

  perform public.log_activity('room', p_room_id, 'status_override',
    'Status manually set to ' || p_status || ': ' || left(p_reason, 300),
    v_room.property_id, p_room_id,
    jsonb_build_object('from', v_room.housekeeping_status, 'to', p_status, 'reason', p_reason));
end;
$$;

-- ---------------------------------------------------------------------------
-- Stays: state machine, schedule propagation, history
-- ---------------------------------------------------------------------------
create or replace function public.stays_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status not in ('reserved', 'checked_in') then
      raise exception 'New stays must be reserved or checked in';
    end if;
    if new.status = 'checked_in' and new.checked_in_at is null then
      new.checked_in_at := now();
    end if;
    return new;
  end if;

  -- UPDATE
  if new.status is distinct from old.status then
    if not (
      (old.status = 'reserved' and new.status in ('checked_in', 'cancelled', 'no_show')) or
      (old.status = 'checked_in' and new.status = 'checked_out') or
      (old.status in ('cancelled', 'no_show') and new.status = 'reserved')
    ) then
      raise exception 'Invalid stay status change from % to %', old.status, new.status;
    end if;
    if new.status = 'checked_in' and new.checked_in_at is null then
      new.checked_in_at := now();
    end if;
    if new.status = 'checked_out' and new.actual_checkout_at is null then
      new.actual_checkout_at := now();
    end if;
    if new.status in ('cancelled', 'no_show') then
      new.cancelled_at := now();
    end if;
    if new.status = 'reserved' then
      new.cancelled_at := null;
      new.checked_in_at := null;
    end if;
  end if;

  if old.status in ('checked_in', 'checked_out') and new.room_id is distinct from old.room_id then
    raise exception 'The room of a stay cannot be changed after check-in';
  end if;
  if old.status = 'checked_out' and new.arrival_date is distinct from old.arrival_date then
    raise exception 'The arrival date of a completed stay cannot be changed';
  end if;
  return new;
end;
$$;

create trigger stays_before_write
  before insert or update on public.stays
  for each row execute function public.stays_before_write();

create or replace function public.stays_after_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_guest text;
  v_room text;
begin
  select full_name into v_guest from public.guests where id = new.guest_id;
  select room_number into v_room from public.rooms where id = new.room_id;

  if tg_op = 'INSERT' then
    perform public.log_activity('stay', new.id, 'stay_created',
      'Stay created for ' || coalesce(v_guest, 'guest') || ' in room ' || coalesce(v_room, '?') ||
      ' (' || new.arrival_date || ' → ' || new.expected_checkout_date || ')',
      new.property_id, new.room_id, '{}'::jsonb, new.owner_id);
    return new;
  end if;

  -- Business rule 6: changing departure date updates linked schedules.
  if new.expected_checkout_date is distinct from old.expected_checkout_date then
    update public.housekeeping_tasks
       set scheduled_date = new.expected_checkout_date
     where stay_id = new.id
       and status = 'pending'
       and scheduled_date = old.expected_checkout_date;
    perform public.log_activity('stay', new.id, 'departure_changed',
      'Expected check-out for ' || coalesce(v_guest, 'guest') || ' changed from ' ||
      old.expected_checkout_date || ' to ' || new.expected_checkout_date,
      new.property_id, new.room_id,
      jsonb_build_object('from', old.expected_checkout_date, 'to', new.expected_checkout_date), new.owner_id);
  end if;

  if new.arrival_date is distinct from old.arrival_date then
    update public.housekeeping_tasks
       set scheduled_date = new.arrival_date
     where stay_id = new.id
       and status = 'pending'
       and task_type = 'pre_arrival'
       and scheduled_date = old.arrival_date;
    perform public.log_activity('stay', new.id, 'arrival_changed',
      'Arrival for ' || coalesce(v_guest, 'guest') || ' changed from ' || old.arrival_date || ' to ' || new.arrival_date,
      new.property_id, new.room_id, '{}'::jsonb, new.owner_id);
  end if;

  if new.room_id is distinct from old.room_id then
    update public.housekeeping_tasks
       set room_id = new.room_id
     where stay_id = new.id and status = 'pending' and task_type = 'pre_arrival';
    perform public.log_activity('stay', new.id, 'room_changed',
      coalesce(v_guest, 'Guest') || ' moved to room ' || coalesce(v_room, '?'),
      new.property_id, new.room_id, '{}'::jsonb, new.owner_id);
  end if;

  if new.status is distinct from old.status then
    if new.status = 'checked_out' then
      -- Business rule 3/5: checkout always puts the room into the cleaning workflow.
      perform public.mark_system_change(true);
      update public.rooms
         set housekeeping_status = 'dirty'
       where id = new.room_id and housekeeping_status <> 'in_progress';
      perform public.mark_system_change(false);
    end if;

    -- Cancelling a reservation cancels its pending pre-arrival tasks.
    if new.status in ('cancelled', 'no_show') then
      update public.housekeeping_tasks
         set status = 'cancelled'
       where stay_id = new.id and status = 'pending' and task_type = 'pre_arrival';
    end if;

    perform public.log_activity('stay', new.id,
      case new.status
        when 'checked_in' then 'checked_in'
        when 'checked_out' then 'checked_out'
        when 'cancelled' then 'stay_cancelled'
        when 'no_show' then 'no_show'
        else 'stay_reinstated'
      end,
      coalesce(v_guest, 'Guest') || ' ' ||
      case new.status
        when 'checked_in' then 'checked in to room '
        when 'checked_out' then 'checked out of room '
        when 'cancelled' then 'reservation cancelled for room '
        when 'no_show' then 'marked as no-show for room '
        else 'reservation reinstated for room '
      end || coalesce(v_room, '?'),
      new.property_id, new.room_id, '{}'::jsonb, new.owner_id);
  end if;
  return new;
end;
$$;

create trigger stays_after_write
  after insert or update on public.stays
  for each row execute function public.stays_after_write();

-- Check-in workflow
create or replace function public.check_in_stay(p_stay_id uuid, p_override boolean default false)
returns public.stays
language plpgsql
set search_path = ''
as $$
declare
  v_stay public.stays;
  v_room public.rooms;
  v_tz text;
  v_today date;
begin
  select * into v_stay from public.stays where id = p_stay_id for update;
  if not found then
    raise exception 'Stay not found';
  end if;
  if v_stay.status <> 'reserved' then
    raise exception 'Only reserved stays can be checked in (current status: %)', v_stay.status;
  end if;

  select * into v_room from public.rooms where id = v_stay.room_id for update;
  select timezone into v_tz from public.properties where id = v_stay.property_id;
  v_today := public.local_today(v_tz);

  if v_stay.arrival_date > v_today then
    raise exception 'This reservation arrives on %. Change the arrival date to check in early.', v_stay.arrival_date;
  end if;
  if v_stay.expected_checkout_date <= v_today then
    raise exception 'The expected check-out date has passed. Update the departure date before checking in.';
  end if;
  if exists (select 1 from public.stays where room_id = v_stay.room_id and status = 'checked_in') then
    raise exception 'Another guest is currently checked in to this room';
  end if;
  if not p_override then
    if v_room.out_of_service then
      raise exception 'Room % is out of service for maintenance', v_room.room_number;
    end if;
    if v_room.housekeeping_status in ('dirty', 'in_progress') then
      raise exception 'Room % has not been cleaned yet', v_room.room_number;
    end if;
  end if;

  update public.stays
     set status = 'checked_in', checked_in_at = now()
   where id = p_stay_id
  returning * into v_stay;

  if p_override and (v_room.out_of_service or v_room.housekeeping_status in ('dirty', 'in_progress')) then
    perform public.log_activity('stay', p_stay_id, 'checkin_override',
      'Check-in completed with manual override (room was not ready)', v_stay.property_id, v_stay.room_id);
  end if;
  return v_stay;
end;
$$;

-- Check-out workflow. Returns the created cleaning task id (or null).
create or replace function public.check_out_stay(
  p_stay_id uuid,
  p_create_task boolean default null,
  p_assigned_to text default null,
  p_priority public.task_priority default 'normal',
  p_notes text default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_stay public.stays;
  v_prop public.properties;
  v_room text;
  v_task_id uuid;
begin
  select * into v_stay from public.stays where id = p_stay_id for update;
  if not found then
    raise exception 'Stay not found';
  end if;
  if v_stay.status <> 'checked_in' then
    raise exception 'Only checked-in guests can be checked out (current status: %)', v_stay.status;
  end if;

  select * into v_prop from public.properties where id = v_stay.property_id;
  select room_number into v_room from public.rooms where id = v_stay.room_id;

  update public.stays
     set status = 'checked_out', actual_checkout_at = now()
   where id = p_stay_id;

  if coalesce(p_create_task, v_prop.auto_create_cleaning_task) then
    insert into public.housekeeping_tasks (owner_id, property_id, room_id, stay_id, task_type, scheduled_date, assigned_to, priority, notes)
    values (v_stay.owner_id, v_stay.property_id, v_stay.room_id, v_stay.id, 'checkout',
            public.local_today(v_prop.timezone), nullif(btrim(p_assigned_to), ''), coalesce(p_priority, 'normal'),
            nullif(btrim(p_notes), ''))
    returning id into v_task_id;
  end if;

  perform public.notify_owner(v_stay.owner_id, 'cleaning_required',
    'Room ' || v_room || ' requires cleaning',
    'Guest checked out at ' || v_prop.name || '.',
    case when v_task_id is not null then '/housekeeping/' || v_task_id else '/rooms/' || v_stay.room_id end,
    v_stay.property_id, 'cleaning_required:' || v_stay.id);
  return v_task_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Housekeeping tasks: timestamps are recorded by the database, never the client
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
    elsif old.status = 'cancelled' and new.status = 'pending' then
      new.started_at := null;
      new.completed_at := null;
      new.cancelled_at := null;
    elsif old.status = 'pending' and new.status = 'completed' then
      raise exception 'Cleaning cannot be completed before it has been started';
    else
      raise exception 'Invalid cleaning status change from % to %', old.status, new.status;
    end if;
  else
    -- Timestamps cannot be edited by hand.
    new.started_at := old.started_at;
    new.completed_at := old.completed_at;
    new.cancelled_at := old.cancelled_at;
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

create trigger tasks_before_write
  before insert or update on public.housekeeping_tasks
  for each row execute function public.tasks_before_write();

create or replace function public.tasks_after_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_room text;
  v_other_in_progress boolean;
  v_minutes integer;
begin
  select room_number into v_room from public.rooms where id = new.room_id;

  if tg_op = 'INSERT' then
    perform public.log_activity('task', new.id, 'task_created',
      'Cleaning task created for room ' || coalesce(v_room, '?') || ' on ' || new.scheduled_date ||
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
    perform public.log_activity('task', new.id,
      case new.status when 'in_progress' then 'cleaning_started'
                      when 'completed' then 'cleaning_completed'
                      when 'cancelled' then 'cleaning_cancelled'
                      else 'cleaning_reopened' end,
      case new.status when 'in_progress' then 'Cleaning started in room ' || coalesce(v_room, '?')
                      when 'completed' then 'Cleaning completed in room ' || coalesce(v_room, '?') || ' (' || v_minutes || ' min)'
                      when 'cancelled' then 'Cleaning cancelled for room ' || coalesce(v_room, '?')
                      else 'Cleaning task reopened for room ' || coalesce(v_room, '?') end,
      new.property_id, new.room_id,
      jsonb_build_object('duration_seconds', new.duration_seconds), new.owner_id);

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

create trigger tasks_after_write
  after insert or update on public.housekeeping_tasks
  for each row execute function public.tasks_after_write();

create or replace function public.start_cleaning(p_task_id uuid)
returns public.housekeeping_tasks
language plpgsql
set search_path = ''
as $$
declare
  v_task public.housekeeping_tasks;
  v_room public.rooms;
begin
  select * into v_task from public.housekeeping_tasks where id = p_task_id for update;
  if not found then
    raise exception 'Cleaning task not found';
  end if;
  if v_task.status <> 'pending' then
    raise exception 'Only pending tasks can be started (current status: %)', v_task.status;
  end if;
  select * into v_room from public.rooms where id = v_task.room_id;
  if v_room.out_of_service then
    raise exception 'Room % is out of service for maintenance', v_room.room_number;
  end if;
  if exists (select 1 from public.housekeeping_tasks where room_id = v_task.room_id and status = 'in_progress') then
    raise exception 'Another cleaning task is already in progress for this room';
  end if;
  update public.housekeeping_tasks set status = 'in_progress' where id = p_task_id returning * into v_task;
  return v_task;
end;
$$;

create or replace function public.complete_cleaning(p_task_id uuid, p_notes text default null)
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
  if v_task.status <> 'in_progress' or v_task.started_at is null then
    raise exception 'Cleaning must be started before it can be completed';
  end if;
  update public.housekeeping_tasks
     set status = 'completed',
         notes = case when coalesce(btrim(p_notes), '') = '' then notes
                      else left(concat_ws(E'\n', notes, btrim(p_notes)), 2000) end
   where id = p_task_id
  returning * into v_task;
  return v_task;
end;
$$;

create or replace function public.cancel_cleaning(p_task_id uuid)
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
  if v_task.status not in ('pending', 'in_progress') then
    raise exception 'Only pending or in-progress tasks can be cancelled';
  end if;
  update public.housekeeping_tasks set status = 'cancelled' where id = p_task_id returning * into v_task;
  return v_task;
end;
$$;

-- ---------------------------------------------------------------------------
-- Maintenance records history
-- ---------------------------------------------------------------------------
create or replace function public.maintenance_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'resolved' and (tg_op = 'INSERT' or old.status <> 'resolved') then
    new.resolved_at := coalesce(new.resolved_at, now());
  elsif new.status <> 'resolved' then
    new.resolved_at := null;
  end if;
  return new;
end;
$$;

create trigger maintenance_before_write
  before insert or update on public.maintenance_records
  for each row execute function public.maintenance_before_write();

create or replace function public.maintenance_after_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_activity('maintenance', new.id, 'maintenance_reported', 'Maintenance reported: ' || new.title,
      new.property_id, new.room_id, '{}'::jsonb, new.owner_id);
  elsif new.status is distinct from old.status then
    perform public.log_activity('maintenance', new.id, 'maintenance_' || new.status,
      'Maintenance "' || new.title || '" marked ' || replace(new.status::text, '_', ' '),
      new.property_id, new.room_id, '{}'::jsonb, new.owner_id);
  end if;
  return new;
end;
$$;

create trigger maintenance_after_write
  after insert or update on public.maintenance_records
  for each row execute function public.maintenance_after_write();

-- ---------------------------------------------------------------------------
-- Room overview: derived room status evaluated in each property's timezone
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
    when r.housekeeping_status = 'cleaned'
         and (r.housekeeping_updated_at at time zone p.timezone)::date = t.today then 'cleaned'
    else 'available'
  end as status,
  (cs.id is not null and cs.expected_checkout_date < t.today) as is_overstay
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
-- Dashboard summary (all counts from real records)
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
  )
  select jsonb_build_object(
    'total_properties', (select count(*) from props),
    'total_rooms', (select count(*) from rooms),
    'occupied_rooms', (select count(*) from rooms where current_stay_id is not null),
    'available_rooms', (select count(*) from rooms where status in ('available', 'cleaned', 'arrival_today')),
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
    'status_breakdown', coalesce((select jsonb_object_agg(status, n) from (
        select status, count(*) as n from rooms group by status) b), '{}'::jsonb)
  );
$$;

-- ---------------------------------------------------------------------------
-- Occupancy report: occupied room-nights per day
-- ---------------------------------------------------------------------------
create or replace function public.report_occupancy(
  p_start date,
  p_end date,
  p_property_id uuid default null,
  p_room_id uuid default null
)
returns table (day date, occupied integer, total_rooms integer)
language sql
stable
set search_path = ''
as $$
  with days as (
    select d::date as day
      from generate_series(p_start, least(p_end, p_start + 730), interval '1 day') d
  ),
  rms as (
    select r.id from public.rooms r
     where (p_property_id is null or r.property_id = p_property_id)
       and (p_room_id is null or r.id = p_room_id)
  ),
  st as (
    select s.room_id,
           coalesce((s.checked_in_at at time zone p.timezone)::date, s.arrival_date) as from_day,
           case when s.status = 'checked_out'
                then greatest((s.actual_checkout_at at time zone p.timezone)::date,
                              coalesce((s.checked_in_at at time zone p.timezone)::date, s.arrival_date) + 1)
                else s.expected_checkout_date end as to_day
      from public.stays s
      join public.properties p on p.id = s.property_id
     where s.status in ('reserved', 'checked_in', 'checked_out')
       and s.room_id in (select id from rms)
  )
  select d.day,
         (select count(distinct st.room_id) from st where d.day >= st.from_day and d.day < st.to_day)::integer,
         (select count(*) from rms)::integer
    from days d
   order by d.day;
$$;

-- ---------------------------------------------------------------------------
-- Notification generation (idempotent, per-user, throttled)
-- ---------------------------------------------------------------------------
create or replace function public.generate_notifications(p_force boolean default false)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_prof public.profiles;
  v_before integer;
  v_after integer;
  r record;
begin
  if v_uid is null then
    return 0;
  end if;
  select * into v_prof from public.profiles where id = v_uid;
  if not found then
    return 0;
  end if;
  if not p_force and v_prof.notifications_generated_at is not null
     and v_prof.notifications_generated_at > now() - interval '10 minutes' then
    return 0;
  end if;

  select count(*) into v_before from public.notifications where owner_id = v_uid;

  -- Upcoming arrivals
  for r in
    select s.id, s.arrival_date, s.property_id, g.full_name, rm.room_number, p.name as pname,
           public.local_today(p.timezone) as today
      from public.stays s
      join public.properties p on p.id = s.property_id
      join public.guests g on g.id = s.guest_id
      join public.rooms rm on rm.id = s.room_id
     where s.owner_id = v_uid and s.status = 'reserved'
       and s.arrival_date between public.local_today(p.timezone)
                              and public.local_today(p.timezone) + v_prof.notification_lead_days
  loop
    perform public.notify_owner(v_uid, 'arrival',
      case when r.arrival_date = r.today then 'Arrival today: ' else 'Upcoming arrival: ' end || r.full_name,
      'Room ' || r.room_number || ' at ' || r.pname || ' on ' || to_char(r.arrival_date, 'Dy DD Mon'),
      '/stays/' || r.id, r.property_id, 'arrival:' || r.id || ':' || r.arrival_date);
  end loop;

  -- Upcoming departures
  for r in
    select s.id, s.expected_checkout_date as d, s.property_id, g.full_name, rm.room_number, p.name as pname,
           public.local_today(p.timezone) as today
      from public.stays s
      join public.properties p on p.id = s.property_id
      join public.guests g on g.id = s.guest_id
      join public.rooms rm on rm.id = s.room_id
     where s.owner_id = v_uid and s.status = 'checked_in'
       and s.expected_checkout_date <= public.local_today(p.timezone) + v_prof.notification_lead_days
  loop
    perform public.notify_owner(v_uid, 'departure',
      case when r.d < r.today then 'Overdue departure: '
           when r.d = r.today then 'Departure today: '
           else 'Upcoming departure: ' end || r.full_name,
      'Room ' || r.room_number || ' at ' || r.pname || ' — expected check-out ' || to_char(r.d, 'Dy DD Mon'),
      '/stays/' || r.id, r.property_id, 'departure:' || r.id || ':' || r.d);
  end loop;

  -- Pending cleaning tasks today: one digest per property per day
  for r in
    select t.property_id, p.name as pname, public.local_today(p.timezone) as today, count(*) as n
      from public.housekeeping_tasks t
      join public.properties p on p.id = t.property_id
     where t.owner_id = v_uid and t.status = 'pending'
       and t.scheduled_date = public.local_today(p.timezone)
     group by t.property_id, p.name, p.timezone
  loop
    perform public.notify_owner(v_uid, 'pending_tasks',
      r.n || ' cleaning task' || case when r.n = 1 then '' else 's' end || ' pending today',
      r.pname, '/housekeeping?status=pending', r.property_id, 'pending_tasks:' || r.property_id || ':' || r.today);
  end loop;

  -- Overdue cleaning tasks: pending past their date, or in progress for over 4 hours
  for r in
    select t.id, t.property_id, t.status, rm.room_number, t.scheduled_date
      from public.housekeeping_tasks t
      join public.properties p on p.id = t.property_id
      join public.rooms rm on rm.id = t.room_id
     where t.owner_id = v_uid
       and ((t.status = 'pending' and t.scheduled_date < public.local_today(p.timezone))
         or (t.status = 'in_progress' and t.started_at < now() - interval '4 hours'))
  loop
    perform public.notify_owner(v_uid, 'task_overdue',
      'Cleaning overdue: room ' || r.room_number,
      case when r.status = 'pending' then 'Scheduled for ' || to_char(r.scheduled_date, 'Dy DD Mon') || ' and not started.'
           else 'In progress for more than 4 hours.' end,
      '/housekeeping/' || r.id, r.property_id, 'task_overdue:' || r.id || ':' || r.status);
  end loop;

  update public.profiles set notifications_generated_at = now() where id = v_uid;
  select count(*) into v_after from public.notifications where owner_id = v_uid;
  return v_after - v_before;
end;
$$;

-- ---------------------------------------------------------------------------
-- Subscription helpers
-- ---------------------------------------------------------------------------
create or replace function public.subscription_effective_status(s public.subscriptions)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when s.id is null then 'pending_payment'
    when s.status = 'suspended' then 'suspended'
    when s.status = 'active' and s.current_period_end > now() then 'active'
    when s.status = 'trialing' and s.trial_ends_at > now() then 'trialing'
    when exists (select 1 from public.payment_submissions ps where ps.user_id = s.user_id and ps.status = 'submitted')
      then 'pending_payment'
    when s.status in ('active', 'trialing', 'expired') then 'expired'
    else 'pending_payment'
  end;
$$;

create or replace function public.my_subscription()
returns table (
  id uuid,
  status public.subscription_status,
  effective_status text,
  billing_cycle public.billing_cycle,
  trial_ends_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  suspended_reason text,
  has_access boolean
)
language sql
stable
set search_path = ''
as $$
  select s.id, s.status, public.subscription_effective_status(s), s.billing_cycle, s.trial_ends_at,
         s.current_period_start, s.current_period_end, s.suspended_reason,
         public.subscription_effective_status(s) in ('active', 'trialing')
    from public.subscriptions s
   where s.user_id = (select auth.uid());
$$;

-- Payment submissions: always enter as 'submitted' and record history.
create or replace function public.payments_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.status := 'submitted';
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.admin_notes := null;
    new.currency := 'MVR';
  end if;
  return new;
end;
$$;

create trigger payments_before_write
  before insert on public.payment_submissions
  for each row execute function public.payments_before_write();

create or replace function public.payments_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.subscription_records (user_id, action, billing_cycle, amount, payment_id, performed_by, notes)
  values (new.user_id, 'payment_submitted', new.billing_cycle, new.amount, new.id, new.user_id,
          'Reference: ' || new.transfer_reference);
  return new;
end;
$$;

create trigger payments_after_insert
  after insert on public.payment_submissions
  for each row execute function public.payments_after_insert();
