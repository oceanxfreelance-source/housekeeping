-- Staff app: on cleaning cards, show the guest the task is for even after they
-- have checked out (e.g. a departure clean), not only the guest in the room now.
-- Name only, as before.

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
               'guest_name', coalesce(ro.current_guest_name, (select g.full_name from public.stays s join public.guests g on g.id = s.guest_id where s.id = t.stay_id)),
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
                   'guest_name', coalesce(ro.current_guest_name, (select g.full_name from public.stays s join public.guests g on g.id = s.guest_id where s.id = t.stay_id)),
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

