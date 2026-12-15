-- Team module: weekly off days, leave requests, boat passes and daily rosters.
--
-- Owners work on these tables through RLS (owner_id = auth.uid()). Staff have
-- no table access: they use the SECURITY DEFINER staff_* functions below,
-- which check that the caller is an active team member of a business with an
-- active subscription, and only ever touch the caller's own records.
-- Only the owner can approve or reject; status changes are guarded by triggers.

-- ---------------------------------------------------------------------------
-- Team members: off days and annual leave allowance
-- ---------------------------------------------------------------------------
alter table public.team_members
  add column off_days smallint[] not null default '{}'
    check (off_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  add column annual_leave_days smallint not null default 30
    check (annual_leave_days between 0 and 366);

alter table public.team_members add constraint team_members_id_owner_key unique (id, owner_id);

grant update (off_days, annual_leave_days) on public.team_members to authenticated;

-- ---------------------------------------------------------------------------
-- Leave requests
-- ---------------------------------------------------------------------------
create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  member_id uuid not null,
  leave_type text not null check (leave_type in ('annual', 'sick', 'emergency', 'off_day', 'unpaid', 'other')),
  start_date date not null,
  end_date date not null,
  days integer generated always as (end_date - start_date + 1) stored,
  reason text check (reason is null or char_length(reason) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  requested_by text not null default 'owner' check (requested_by in ('owner', 'staff')),
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date and end_date - start_date < 120),
  foreign key (member_id, owner_id) references public.team_members (id, owner_id) on delete cascade
);
create index leave_requests_owner_idx on public.leave_requests (owner_id, start_date desc);
create index leave_requests_member_idx on public.leave_requests (member_id, start_date);

-- ---------------------------------------------------------------------------
-- Boat passes
-- ---------------------------------------------------------------------------
create table public.boat_passes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  member_id uuid not null,
  pass_code text not null default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  travel_date date not null,
  depart_time time,
  return_date date,
  return_time time,
  destination text not null check (char_length(btrim(destination)) between 1 and 120),
  reason text check (reason is null or char_length(reason) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  requested_by text not null default 'owner' check (requested_by in ('owner', 'staff')),
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (return_date is null or (return_date >= travel_date and return_date - travel_date < 60)),
  unique (owner_id, pass_code),
  foreign key (member_id, owner_id) references public.team_members (id, owner_id) on delete cascade
);
create index boat_passes_owner_idx on public.boat_passes (owner_id, travel_date desc);
create index boat_passes_member_idx on public.boat_passes (member_id, travel_date);

-- ---------------------------------------------------------------------------
-- Roster: one shift per person per day
-- ---------------------------------------------------------------------------
create table public.roster_shifts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  member_id uuid not null,
  shift_date date not null,
  shift text not null check (shift in ('morning', 'afternoon', 'evening', 'night', 'split', 'off')),
  start_time time,
  end_time time,
  area text check (area is null or char_length(area) <= 120),
  notes text check (notes is null or char_length(notes) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, shift_date),
  foreign key (member_id, owner_id) references public.team_members (id, owner_id) on delete cascade
);
create index roster_shifts_owner_idx on public.roster_shifts (owner_id, shift_date);

create trigger leave_requests_updated_at before update on public.leave_requests
  for each row execute function public.set_updated_at();
create trigger boat_passes_updated_at before update on public.boat_passes
  for each row execute function public.set_updated_at();
create trigger roster_shifts_updated_at before update on public.roster_shifts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Status rules shared by leave requests and boat passes
--   pending  -> approved | rejected | cancelled
--   approved -> cancelled
-- decided_at is set by the database. Dates can only change while pending.
-- ---------------------------------------------------------------------------
create or replace function public.team_request_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.decided_at := case when new.status in ('approved', 'rejected') then now() else null end;
    if new.status = 'cancelled' then
      raise exception 'A new request cannot start cancelled';
    end if;
    return new;
  end if;

  if new.owner_id <> old.owner_id or new.member_id <> old.member_id or new.requested_by <> old.requested_by then
    raise exception 'This request belongs to someone else';
  end if;

  if new.status <> old.status then
    if not (
      (old.status = 'pending' and new.status in ('approved', 'rejected', 'cancelled'))
      or (old.status = 'approved' and new.status = 'cancelled')
    ) then
      raise exception 'This request is already % and cannot be changed to %', old.status, new.status;
    end if;
    if new.status in ('approved', 'rejected') then
      new.decided_at := now();
    end if;
  else
    new.decided_at := old.decided_at;
  end if;

  if old.status <> 'pending' then
    if tg_table_name = 'leave_requests' then
      if (new.start_date, new.end_date, new.leave_type) is distinct from (old.start_date, old.end_date, old.leave_type) then
        raise exception 'Dates can only be changed while the request is pending';
      end if;
    elsif (new.travel_date, new.return_date, new.depart_time, new.return_time, new.destination)
          is distinct from (old.travel_date, old.return_date, old.depart_time, old.return_time, old.destination) then
      raise exception 'Travel details can only be changed while the pass is pending';
    end if;
  end if;
  return new;
end;
$$;

create trigger leave_requests_before_write before insert or update on public.leave_requests
  for each row execute function public.team_request_before_write();
create trigger boat_passes_before_write before insert or update on public.boat_passes
  for each row execute function public.team_request_before_write();

-- Leave for the same person cannot overlap other pending or approved leave.
create or replace function public.leave_no_overlap()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status in ('pending', 'approved') and exists (
    select 1 from public.leave_requests l
     where l.member_id = new.member_id
       and l.id <> new.id
       and l.status in ('pending', 'approved')
       and daterange(l.start_date, l.end_date, '[]') && daterange(new.start_date, new.end_date, '[]')
  ) then
    raise exception 'This overlaps leave that is already requested or approved for these dates';
  end if;
  return new;
end;
$$;

create trigger leave_requests_no_overlap before insert or update on public.leave_requests
  for each row execute function public.leave_no_overlap();

-- ---------------------------------------------------------------------------
-- Notifications for the owner when staff ask for something
-- ---------------------------------------------------------------------------
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'arrival', 'departure', 'cleaning_required', 'pending_tasks', 'task_overdue', 'cleaning_completed',
  'subscription', 'service_request', 'staff_request'
));

create or replace function public.team_request_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if new.requested_by <> 'staff' then
    return new;
  end if;
  select display_name into v_name from public.team_members where id = new.member_id;
  if tg_table_name = 'leave_requests' then
    perform public.notify_owner(
      new.owner_id, 'staff_request',
      format('%s asked for leave', v_name),
      format('%s leave, %s to %s (%s day%s)', initcap(replace(new.leave_type, '_', ' ')),
             to_char(new.start_date, 'DD Mon'), to_char(new.end_date, 'DD Mon'), new.days,
             case when new.days = 1 then '' else 's' end),
      '/team?tab=leave', null, 'leave:' || new.id::text);
  else
    perform public.notify_owner(
      new.owner_id, 'staff_request',
      format('%s asked for a boat pass', v_name),
      format('To %s on %s', new.destination, to_char(new.travel_date, 'DD Mon')),
      '/team?tab=boat', null, 'boat:' || new.id::text);
  end if;
  return new;
end;
$$;
revoke all on function public.team_request_after_insert() from public, anon, authenticated;

create trigger leave_requests_after_insert after insert on public.leave_requests
  for each row execute function public.team_request_after_insert();
create trigger boat_passes_after_insert after insert on public.boat_passes
  for each row execute function public.team_request_after_insert();

-- ---------------------------------------------------------------------------
-- RLS: owners manage their own team's records
-- ---------------------------------------------------------------------------
alter table public.leave_requests enable row level security;
alter table public.boat_passes enable row level security;
alter table public.roster_shifts enable row level security;

create policy "leave: owner reads" on public.leave_requests for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "leave: owner adds" on public.leave_requests for insert to authenticated
  with check (owner_id = (select auth.uid()) and requested_by = 'owner');
create policy "leave: owner updates" on public.leave_requests for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "leave: owner deletes" on public.leave_requests for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy "boat: owner reads" on public.boat_passes for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "boat: owner adds" on public.boat_passes for insert to authenticated
  with check (owner_id = (select auth.uid()) and requested_by = 'owner');
create policy "boat: owner updates" on public.boat_passes for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "boat: owner deletes" on public.boat_passes for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy "roster: owner reads" on public.roster_shifts for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "roster: owner adds" on public.roster_shifts for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "roster: owner updates" on public.roster_shifts for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "roster: owner deletes" on public.roster_shifts for delete to authenticated
  using (owner_id = (select auth.uid()));

revoke all on public.leave_requests, public.boat_passes, public.roster_shifts from anon;

-- ---------------------------------------------------------------------------
-- Owner helpers (run as the caller, so RLS applies)
-- ---------------------------------------------------------------------------
create or replace function public.decide_team_request(p_kind text, p_id uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_status text := case when p_approve then 'approved' else 'rejected' end;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_count int;
begin
  if p_kind = 'leave' then
    update public.leave_requests set status = v_status, decision_note = left(v_note, 500)
     where id = p_id and status = 'pending';
  elsif p_kind = 'boat' then
    update public.boat_passes set status = v_status, decision_note = left(v_note, 500)
     where id = p_id and status = 'pending';
  else
    raise exception 'Unknown request type';
  end if;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'This request was not found or has already been decided' using errcode = 'P0002';
  end if;
end;
$$;

-- Copy one week of shifts onto another week, keeping shifts already planned there.
create or replace function public.copy_roster_week(p_from date, p_to date)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count int;
begin
  if p_from is null or p_to is null or p_from = p_to then
    raise exception 'Choose two different weeks';
  end if;
  insert into public.roster_shifts (owner_id, member_id, shift_date, shift, start_time, end_time, area, notes)
  select r.owner_id, r.member_id, r.shift_date + (p_to - p_from), r.shift, r.start_time, r.end_time, r.area, r.notes
    from public.roster_shifts r
    join public.team_members m on m.id = r.member_id and m.active
   where r.owner_id = (select auth.uid())
     and r.shift_date between p_from and p_from + 6
  on conflict (member_id, shift_date) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.decide_team_request(text, uuid, boolean, text) from public, anon;
revoke all on function public.copy_roster_week(date, date) from public, anon;
grant execute on function public.decide_team_request(text, uuid, boolean, text) to authenticated;
grant execute on function public.copy_roster_week(date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Staff functions
-- ---------------------------------------------------------------------------
create or replace function public.staff_member_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.team_members where user_id = (select auth.uid()) and active;
$$;
revoke all on function public.staff_member_id() from public, anon;

-- My roster, leave, boat passes and leave balance.
create or replace function public.staff_team()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_owner uuid := public.staff_require();
  v_member public.team_members;
  v_today date;
begin
  select * into v_member from public.team_members where user_id = (select auth.uid());
  select public.local_today(coalesce(timezone, 'UTC')) into v_today from public.profiles where id = v_owner;

  return jsonb_build_object(
    'today', v_today,
    'off_days', to_jsonb(v_member.off_days),
    'annual_allowance', v_member.annual_leave_days,
    'annual_used', coalesce((
      select sum(days) from public.leave_requests
       where member_id = v_member.id and leave_type = 'annual' and status = 'approved'
         and extract(year from start_date) = extract(year from v_today)
    ), 0),
    'roster', coalesce((
      select jsonb_agg(jsonb_build_object(
               'shift_date', r.shift_date, 'shift', r.shift, 'start_time', r.start_time, 'end_time', r.end_time,
               'area', r.area, 'notes', r.notes) order by r.shift_date)
        from public.roster_shifts r
       where r.member_id = v_member.id and r.shift_date between v_today - 1 and v_today + 13
    ), '[]'::jsonb),
    'leave', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', l.id, 'leave_type', l.leave_type, 'start_date', l.start_date, 'end_date', l.end_date,
               'days', l.days, 'reason', l.reason, 'status', l.status, 'decision_note', l.decision_note,
               'created_at', l.created_at) order by l.start_date desc)
        from public.leave_requests l
       where l.member_id = v_member.id and l.end_date >= v_today - 90
    ), '[]'::jsonb),
    'boat_passes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', b.id, 'pass_code', b.pass_code, 'travel_date', b.travel_date, 'depart_time', b.depart_time,
               'return_date', b.return_date, 'return_time', b.return_time, 'destination', b.destination,
               'reason', b.reason, 'status', b.status, 'decision_note', b.decision_note, 'created_at', b.created_at)
             order by b.travel_date desc)
        from public.boat_passes b
       where b.member_id = v_member.id and coalesce(b.return_date, b.travel_date) >= v_today - 30
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.staff_request_leave(p_type text, p_start date, p_end date, p_reason text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := public.staff_require();
  v_member uuid := public.staff_member_id();
  v_today date;
  v_id uuid;
begin
  select public.local_today(coalesce(timezone, 'UTC')) into v_today from public.profiles where id = v_owner;
  if p_type not in ('annual', 'sick', 'emergency', 'off_day', 'unpaid', 'other') then
    raise exception 'Choose a leave type';
  end if;
  if p_start is null or p_end is null or p_end < p_start then
    raise exception 'The last day must be on or after the first day';
  end if;
  if p_start < v_today - 30 then
    raise exception 'Leave can be requested at most 30 days back';
  end if;
  insert into public.leave_requests (owner_id, member_id, leave_type, start_date, end_date, reason, requested_by)
  values (v_owner, v_member, p_type, p_start, p_end, left(nullif(btrim(coalesce(p_reason, '')), ''), 500), 'staff')
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.staff_request_boat_pass(
  p_travel_date date,
  p_depart_time time,
  p_return_date date,
  p_return_time time,
  p_destination text,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := public.staff_require();
  v_member uuid := public.staff_member_id();
  v_today date;
  v_id uuid;
begin
  select public.local_today(coalesce(timezone, 'UTC')) into v_today from public.profiles where id = v_owner;
  if p_travel_date is null or p_travel_date < v_today then
    raise exception 'Choose today or a later date';
  end if;
  if p_return_date is not null and p_return_date < p_travel_date then
    raise exception 'The return date must be on or after the travel date';
  end if;
  if nullif(btrim(coalesce(p_destination, '')), '') is null then
    raise exception 'Where are you going?';
  end if;
  insert into public.boat_passes (owner_id, member_id, travel_date, depart_time, return_date, return_time, destination, reason, requested_by)
  values (v_owner, v_member, p_travel_date, p_depart_time, p_return_date, p_return_time,
          left(btrim(p_destination), 120), left(nullif(btrim(coalesce(p_reason, '')), ''), 500), 'staff')
  returning id into v_id;
  return v_id;
end;
$$;

-- Staff can withdraw their own request while it is still pending.
create or replace function public.staff_cancel_request(p_kind text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member uuid;
  v_count int;
begin
  perform public.staff_require();
  v_member := public.staff_member_id();
  if p_kind = 'leave' then
    update public.leave_requests set status = 'cancelled' where id = p_id and member_id = v_member and status = 'pending';
  elsif p_kind = 'boat' then
    update public.boat_passes set status = 'cancelled' where id = p_id and member_id = v_member and status = 'pending';
  else
    raise exception 'Unknown request type';
  end if;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'Only your own pending requests can be withdrawn' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.staff_team() from public, anon;
revoke all on function public.staff_request_leave(text, date, date, text) from public, anon;
revoke all on function public.staff_request_boat_pass(date, time, date, time, text, text) from public, anon;
revoke all on function public.staff_cancel_request(text, uuid) from public, anon;
grant execute on function public.staff_team() to authenticated;
grant execute on function public.staff_request_leave(text, date, date, text) to authenticated;
grant execute on function public.staff_request_boat_pass(date, time, date, time, text, text) to authenticated;
grant execute on function public.staff_cancel_request(text, uuid) to authenticated;
