-- Room inspections with photo follow-ups, and guest names in the staff app.
--
-- After a room is cleaned, the owner or a supervisor inspects it: Passed, or
-- Needs fixing with notes and photos. A failed inspection goes straight to the
-- room attendant who cleaned it; they fix it and mark it fixed, and the room
-- can be inspected again. The latest inspection of a task is its current state.
--
-- All writes go through SECURITY DEFINER functions that check, in the
-- database, who the caller is: the owner, an active supervisor of that owner,
-- or (for "fixed") the attendant the follow-up was sent to.

alter table public.housekeeping_tasks
  add constraint housekeeping_tasks_id_owner_key unique (id, owner_id);

create table public.task_inspections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  property_id uuid not null,
  room_id uuid not null,
  task_id uuid not null,
  status text not null check (status in ('passed', 'needs_fix', 'fixed')),
  notes text check (notes is null or char_length(notes) <= 1000),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 4),
  inspector_user_id uuid references public.profiles (id) on delete set null,
  inspector_name text not null check (char_length(inspector_name) between 1 and 120),
  attendant_user_id uuid references public.profiles (id) on delete set null,
  attendant_name text check (attendant_name is null or char_length(attendant_name) <= 120),
  fixed_at timestamptz,
  fixed_by_name text check (fixed_by_name is null or char_length(fixed_by_name) <= 120),
  fix_note text check (fix_note is null or char_length(fix_note) <= 1000),
  fix_photo_path text check (fix_photo_path is null or char_length(fix_photo_path) <= 300),
  created_at timestamptz not null default now(),
  foreign key (task_id, owner_id) references public.housekeeping_tasks (id, owner_id) on delete cascade,
  foreign key (room_id, owner_id) references public.rooms (id, owner_id) on delete cascade,
  foreign key (property_id, owner_id) references public.properties (id, owner_id) on delete cascade,
  constraint inspections_fixed_state check ((status = 'fixed') = (fixed_at is not null))
);
create index task_inspections_task_idx on public.task_inspections (task_id, created_at desc);
create index task_inspections_owner_idx on public.task_inspections (owner_id, created_at desc);
create index task_inspections_attendant_idx on public.task_inspections (attendant_user_id) where status = 'needs_fix';

alter table public.task_inspections enable row level security;
create policy "inspections: owner reads" on public.task_inspections for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "inspections: owner deletes" on public.task_inspections for delete to authenticated
  using (owner_id = (select auth.uid()));
revoke all on public.task_inspections from anon, authenticated;
grant select, delete on public.task_inspections to authenticated;

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'arrival', 'departure', 'cleaning_required', 'pending_tasks', 'task_overdue', 'cleaning_completed',
  'subscription', 'service_request', 'staff_request', 'lost_found', 'inspection'
));

-- ---------------------------------------------------------------------------
-- Photos: private bucket, files under "<owner id>/<file>"
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('inspections', 'inspections', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "inspections: upload to own business"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'inspections'
              and (storage.foldername(name))[1] = coalesce(public.staff_employer(), (select auth.uid()))::text);

create policy "inspections: read own business"
  on storage.objects for select to authenticated
  using (bucket_id = 'inspections'
         and (storage.foldername(name))[1] = coalesce(public.staff_employer(), (select auth.uid()))::text);

create policy "inspections: owner deletes photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'inspections' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Who is calling: the owner, or an active staff member (with their role)
-- ---------------------------------------------------------------------------
create or replace function public.inspection_photos_ok(p_owner uuid, p_paths text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(p like p_owner::text || '/%' and char_length(p) <= 300 and p not like '%..%'), true)
    from unnest(coalesce(p_paths, '{}'::text[])) p;
$$;

-- Inspect a cleaned room. Owners and supervisors only.
create or replace function public.inspect_task(
  p_task_id uuid,
  p_passed boolean,
  p_notes text default null,
  p_photo_paths text[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_owner uuid;
  v_name text;
  v_task public.housekeeping_tasks;
  v_room text;
  v_notes text := left(nullif(btrim(coalesce(p_notes, '')), ''), 1000);
  v_photos text[] := coalesce(p_photo_paths, '{}'::text[]);
  v_id uuid;
begin
  if v_me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select * into v_task from public.housekeeping_tasks where id = p_task_id for update;
  if v_task.id is null then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;

  if v_task.owner_id = v_me then
    v_owner := v_me;
    select coalesce(nullif(btrim(full_name), ''), 'Manager') into v_name from public.profiles where id = v_me;
    if not public.has_service_access(v_owner) then
      raise exception 'Your subscription is not active' using errcode = '42501';
    end if;
  else
    v_owner := public.staff_require();
    if v_owner <> v_task.owner_id then
      raise exception 'Task not found' using errcode = 'P0002';
    end if;
    select display_name into v_name from public.team_members
     where user_id = v_me and owner_id = v_owner and active and role = 'supervisor';
    if v_name is null then
      raise exception 'Only supervisors can inspect rooms' using errcode = '42501';
    end if;
  end if;

  if v_task.status <> 'completed' then
    raise exception 'Only finished cleanings can be inspected' using errcode = 'P0001';
  end if;
  if cardinality(v_photos) > 4 then
    raise exception 'Add up to 4 photos' using errcode = 'P0001';
  end if;
  if not public.inspection_photos_ok(v_owner, v_photos) then
    raise exception 'Invalid photo' using errcode = 'P0001';
  end if;
  if not p_passed and v_notes is null and cardinality(v_photos) = 0 then
    raise exception 'Say what needs fixing or add a photo' using errcode = 'P0001';
  end if;

  insert into public.task_inspections (owner_id, property_id, room_id, task_id, status, notes, photo_paths,
    inspector_user_id, inspector_name, attendant_user_id, attendant_name)
  values (v_owner, v_task.property_id, v_task.room_id, v_task.id,
    case when p_passed then 'passed' else 'needs_fix' end, v_notes, v_photos,
    v_me, v_name, v_task.assigned_user_id, v_task.assigned_to)
  returning id into v_id;

  select room_number into v_room from public.rooms where id = v_task.room_id;

  -- A room that failed inspection is not ready: back to "cleaning required"
  -- until the attendant marks it fixed.
  perform public.mark_system_change(true);
  if p_passed then
    update public.rooms set housekeeping_status = 'cleaned'
     where id = v_task.room_id and housekeeping_status = 'dirty'
       and exists (select 1 from public.task_inspections i
                    where i.task_id = v_task.id and i.id <> v_id and i.status in ('needs_fix', 'fixed'));
  else
    update public.rooms set housekeeping_status = 'dirty'
     where id = v_task.room_id and housekeeping_status in ('cleaned', 'clean');
  end if;
  perform public.mark_system_change(false);

  perform public.log_activity('task', v_task.id,
    case when p_passed then 'inspection_passed' else 'inspection_failed' end,
    left(case when p_passed then 'Room ' || coalesce(v_room, '?') || ' passed inspection by ' || v_name
         else 'Room ' || coalesce(v_room, '?') || ' needs fixing (inspected by ' || v_name || ')'
              || coalesce(': ' || v_notes, '') end, 500),
    v_task.property_id, v_task.room_id,
    jsonb_build_object('inspection_id', v_id, 'photos', cardinality(v_photos)), v_owner);

  if not p_passed and v_owner <> v_me then
    perform public.notify_owner(v_owner, 'inspection',
      'Room ' || coalesce(v_room, '?') || ' needs fixing',
      left(coalesce(v_notes, 'See photos') || ' · inspected by ' || v_name
           || coalesce(' · sent to ' || v_task.assigned_to, ''), 500),
      '/housekeeping/' || v_task.id, v_task.property_id, 'inspection:' || v_id);
  end if;
  return v_id;
end;
$$;

-- The attendant (or the owner) marks a follow-up as fixed.
create or replace function public.fix_inspection(p_id uuid, p_note text default null, p_photo_path text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_owner uuid;
  v_name text;
  v_insp public.task_inspections;
  v_room text;
  v_note text := left(nullif(btrim(coalesce(p_note, '')), ''), 1000);
begin
  if v_me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  select * into v_insp from public.task_inspections where id = p_id for update;
  if v_insp.id is null then
    raise exception 'Follow-up not found' using errcode = 'P0002';
  end if;

  if v_insp.owner_id = v_me then
    v_owner := v_me;
    select coalesce(nullif(btrim(full_name), ''), 'Manager') into v_name from public.profiles where id = v_me;
  else
    v_owner := public.staff_require();
    select display_name into v_name from public.team_members where user_id = v_me and owner_id = v_owner and active;
    if v_owner <> v_insp.owner_id or v_name is null then
      raise exception 'Follow-up not found' using errcode = 'P0002';
    end if;
    if v_insp.attendant_user_id is distinct from v_me
       and not exists (select 1 from public.team_members where user_id = v_me and owner_id = v_owner and role = 'supervisor') then
      raise exception 'This follow-up was sent to someone else' using errcode = '42501';
    end if;
  end if;

  if v_insp.status <> 'needs_fix' then
    raise exception 'This follow-up is already closed' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.task_inspections
              where task_id = v_insp.task_id and created_at > v_insp.created_at) then
    raise exception 'This room has been inspected again since' using errcode = 'P0001';
  end if;
  if p_photo_path is not null and not public.inspection_photos_ok(v_owner, array[p_photo_path]) then
    raise exception 'Invalid photo' using errcode = 'P0001';
  end if;

  update public.task_inspections
     set status = 'fixed', fixed_at = now(), fixed_by_name = v_name, fix_note = v_note, fix_photo_path = p_photo_path
   where id = p_id;

  perform public.mark_system_change(true);
  update public.rooms set housekeeping_status = 'cleaned'
   where id = v_insp.room_id and housekeeping_status = 'dirty';
  perform public.mark_system_change(false);

  select room_number into v_room from public.rooms where id = v_insp.room_id;
  perform public.log_activity('task', v_insp.task_id, 'inspection_fixed',
    left('Room ' || coalesce(v_room, '?') || ' fixed by ' || v_name || coalesce(': ' || v_note, ''), 500),
    v_insp.property_id, v_insp.room_id, jsonb_build_object('inspection_id', p_id), v_owner);
  if v_owner <> v_me then
    perform public.notify_owner(v_owner, 'inspection',
      'Room ' || coalesce(v_room, '?') || ' fixed',
      left(v_name || ' fixed it' || coalesce(': ' || v_note, '') || '. Ready to inspect again.', 500),
      '/housekeeping/' || v_insp.task_id, v_insp.property_id, 'inspection_fixed:' || p_id);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Staff app: guest names (name only), follow-ups, and the supervisor's list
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
               'open_requests', ro.open_requests, 'designation', ro.designation,
               'guest_name', ro.current_guest_name,
               'arriving_guest_name', case when ro.next_arrival_date <= ro.local_today then ro.next_guest_name end)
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
               'skip_reason', t.skip_reason, 'skipped_at', t.skipped_at,
               'guest_name', ro.current_guest_name,
               'arriving_guest_name', case when ro.next_arrival_date <= ro.local_today then ro.next_guest_name end,
               'inspection', (select i.status from public.task_inspections i
                               where i.task_id = t.id order by i.created_at desc limit 1))
             order by (t.status in ('completed', 'cancelled')), (t.status <> 'in_progress'),
                      case t.priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end,
                      t.scheduled_date, r.room_number)
        from public.housekeeping_tasks t
        join public.rooms r on r.id = t.room_id
        join public.properties p on p.id = t.property_id
        left join public.room_overview ro on ro.id = t.room_id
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
    -- Rooms that failed inspection and were sent to me to fix.
    'follow_ups', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', i.id, 'task_id', i.task_id, 'room_number', r.room_number, 'property_name', p.name,
               'notes', i.notes, 'photo_paths', to_jsonb(i.photo_paths), 'inspector_name', i.inspector_name,
               'created_at', i.created_at, 'task_type', t.task_type)
             order by i.created_at)
        from public.task_inspections i
        join public.housekeeping_tasks t on t.id = i.task_id
        join public.rooms r on r.id = i.room_id
        join public.properties p on p.id = i.property_id
       where i.owner_id = v_owner and i.attendant_user_id = v_me and i.status = 'needs_fix'
         and not exists (select 1 from public.task_inspections n where n.task_id = i.task_id and n.created_at > i.created_at)
    ), '[]'::jsonb),
    -- Supervisors: cleanings finished today, and older ones still waiting on a fix.
    'inspections', case when v_member.role = 'supervisor' then coalesce((
      select jsonb_agg(x.j order by x.rank, x.completed_at desc)
        from (
          select jsonb_build_object(
                   'task_id', t.id, 'room_number', r.room_number, 'property_name', p.name, 'task_type', t.task_type,
                   'completed_at', t.completed_at, 'duration_seconds', t.duration_seconds, 'cleaned_by', t.assigned_to,
                   'guest_name', ro.current_guest_name,
                   'arriving_guest_name', case when ro.next_arrival_date <= ro.local_today then ro.next_guest_name end,
                   'inspection', case when li.id is null then null else jsonb_build_object(
                     'id', li.id, 'status', li.status, 'notes', li.notes, 'photo_paths', to_jsonb(li.photo_paths),
                     'inspector_name', li.inspector_name, 'created_at', li.created_at,
                     'fixed_at', li.fixed_at, 'fixed_by_name', li.fixed_by_name, 'fix_note', li.fix_note,
                     'fix_photo_path', li.fix_photo_path) end) as j,
                 case coalesce(li.status, 'new') when 'fixed' then 0 when 'new' then 1 when 'needs_fix' then 2 else 3 end as rank,
                 t.completed_at
            from public.housekeeping_tasks t
            join public.rooms r on r.id = t.room_id
            join public.properties p on p.id = t.property_id
            left join public.room_overview ro on ro.id = t.room_id
            left join lateral (
              select * from public.task_inspections i where i.task_id = t.id order by i.created_at desc limit 1
            ) li on true
           where t.owner_id = v_owner and t.status = 'completed'
             and ((t.completed_at at time zone p.timezone)::date = public.local_today(p.timezone)
                  or li.status in ('needs_fix', 'fixed'))
           limit 200
        ) x
    ), '[]'::jsonb) end,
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

revoke all on function public.inspection_photos_ok(uuid, text[]) from public, anon;
revoke all on function public.inspect_task(uuid, boolean, text, text[]) from public, anon;
revoke all on function public.fix_inspection(uuid, text, text) from public, anon;
grant execute on function public.inspection_photos_ok(uuid, text[]) to authenticated;
grant execute on function public.inspect_task(uuid, boolean, text, text[]) to authenticated;
grant execute on function public.fix_inspection(uuid, text, text) to authenticated;
