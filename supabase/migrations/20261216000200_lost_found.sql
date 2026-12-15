-- Lost & found: items found by staff or the manager, where they are stored,
-- and what happened to them (returned to the guest, donated or disposed of).
--
-- Owners work through RLS. Staff log items only through staff_log_found_item
-- (SECURITY DEFINER), which checks they are an active team member and files
-- the item under their employer. Photos live in a private bucket under
-- "<owner id>/…"; staff upload into their employer's folder.

create table public.lost_found_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  item_no integer not null,
  property_id uuid not null,
  room_id uuid,
  description text not null check (char_length(btrim(description)) between 1 and 300),
  category text not null default 'other' check (category in (
    'electronics', 'jewellery', 'money', 'documents', 'clothing', 'bags', 'toiletries', 'toys', 'other')),
  found_location text check (found_location is null or char_length(found_location) <= 120),
  found_at timestamptz not null default now(),
  found_by_name text check (found_by_name is null or char_length(found_by_name) <= 80),
  found_by_user_id uuid references public.profiles (id) on delete set null,
  guest_name text check (guest_name is null or char_length(guest_name) <= 120),
  guest_contact text check (guest_contact is null or char_length(guest_contact) <= 160),
  storage_location text check (storage_location is null or char_length(storage_location) <= 120),
  valuable boolean not null default false,
  hold_until date,
  photo_path text check (photo_path is null or char_length(photo_path) <= 300),
  status text not null default 'stored' check (status in ('stored', 'returned', 'donated', 'disposed')),
  returned_to text check (returned_to is null or char_length(returned_to) <= 120),
  return_method text check (return_method is null or return_method in ('in_person', 'courier', 'handed_to_staff', 'other')),
  closed_at timestamptz,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, item_no),
  check (photo_path is null or photo_path like owner_id::text || '/%'),
  foreign key (property_id, owner_id) references public.properties (id, owner_id) on delete cascade,
  foreign key (room_id, owner_id) references public.rooms (id, owner_id) on delete set null (room_id)
);
create index lost_found_owner_idx on public.lost_found_items (owner_id, found_at desc);
create index lost_found_status_idx on public.lost_found_items (owner_id, status);

create trigger lost_found_updated_at before update on public.lost_found_items
  for each row execute function public.set_updated_at();

-- Numbering, property from room, hold period and status timestamps.
create or replace function public.lost_found_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_tz text;
begin
  if new.room_id is not null then
    select property_id into new.property_id from public.rooms where id = new.room_id and owner_id = new.owner_id;
  end if;

  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext('lost_found:' || new.owner_id::text));
    select coalesce(max(item_no), 0) + 1 into new.item_no from public.lost_found_items where owner_id = new.owner_id;
    if new.hold_until is null then
      select timezone into v_tz from public.properties where id = new.property_id;
      new.hold_until := (new.found_at at time zone coalesce(v_tz, 'UTC'))::date
                        + case when new.valuable then 180 else 90 end;
    end if;
  else
    if new.item_no <> old.item_no or new.owner_id <> old.owner_id then
      raise exception 'The item number cannot be changed';
    end if;
  end if;

  if new.status = 'stored' then
    new.closed_at := null;
    new.returned_to := null;
    new.return_method := null;
  elsif tg_op = 'INSERT' or old.status = 'stored' then
    new.closed_at := now();
  else
    new.closed_at := old.closed_at;
  end if;
  if new.status = 'returned' and nullif(btrim(coalesce(new.returned_to, '')), '') is null then
    raise exception 'Enter who the item was returned to';
  end if;
  return new;
end;
$$;

create trigger lost_found_before_write before insert or update on public.lost_found_items
  for each row execute function public.lost_found_before_write();

-- Activity log entry for the room, and a notification when staff log an item.
alter table public.activity_log drop constraint activity_log_entity_type_check;
alter table public.activity_log add constraint activity_log_entity_type_check check (entity_type in (
  'property', 'room', 'guest', 'stay', 'task', 'maintenance', 'lost_found'));

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'arrival', 'departure', 'cleaning_required', 'pending_tasks', 'task_overdue', 'cleaning_completed',
  'subscription', 'service_request', 'staff_request', 'lost_found'
));

create or replace function public.lost_found_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room text;
  v_code text := 'LF-' || lpad(new.item_no::text, 4, '0');
begin
  select room_number into v_room from public.rooms where id = new.room_id;
  if tg_op = 'INSERT' then
    insert into public.activity_log (owner_id, property_id, room_id, entity_type, entity_id, action, message, metadata)
    values (new.owner_id, new.property_id, new.room_id, 'lost_found', new.id, 'item_found',
            left(format('%s found%s: %s', v_code, coalesce(' in room ' || v_room, coalesce(' at ' || new.found_location, '')), new.description), 500),
            jsonb_build_object('category', new.category, 'found_by', new.found_by_name));
    if new.found_by_user_id is not null and new.found_by_user_id <> new.owner_id then
      perform public.notify_owner(
        new.owner_id, 'lost_found',
        left(format('%s found %s', coalesce(new.found_by_name, 'Staff'), new.description), 160),
        left(format('%s%s · stored at %s', v_code, coalesce(' · room ' || v_room, ''), coalesce(new.storage_location, 'not set')), 500),
        '/lost-found?item=' || new.id::text, new.property_id, 'lf:' || new.id::text);
    end if;
  elsif new.status <> old.status then
    insert into public.activity_log (owner_id, property_id, room_id, entity_type, entity_id, action, message, metadata)
    values (new.owner_id, new.property_id, new.room_id, 'lost_found', new.id, 'item_' || new.status,
            left(case new.status
                   when 'returned' then format('%s returned to %s', v_code, new.returned_to)
                   when 'stored' then format('%s back in storage', v_code)
                   else format('%s %s', v_code, new.status)
                 end, 500),
            jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return new;
end;
$$;
revoke all on function public.lost_found_after_write() from public, anon, authenticated;

create trigger lost_found_after_write after insert or update on public.lost_found_items
  for each row execute function public.lost_found_after_write();

-- RLS
alter table public.lost_found_items enable row level security;
create policy "lost_found: owner reads" on public.lost_found_items for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "lost_found: owner adds" on public.lost_found_items for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "lost_found: owner updates" on public.lost_found_items for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "lost_found: owner deletes" on public.lost_found_items for delete to authenticated
  using (owner_id = (select auth.uid()));
revoke all on public.lost_found_items from anon;

-- ---------------------------------------------------------------------------
-- Photos: private bucket, files under "<owner id>/<file>"
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lost-found', 'lost-found', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "lost-found: upload to own business"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'lost-found'
              and (storage.foldername(name))[1] = coalesce(public.staff_employer(), (select auth.uid()))::text);

create policy "lost-found: read own business"
  on storage.objects for select to authenticated
  using (bucket_id = 'lost-found'
         and (storage.foldername(name))[1] = coalesce(public.staff_employer(), (select auth.uid()))::text);

create policy "lost-found: owner deletes"
  on storage.objects for delete to authenticated
  using (bucket_id = 'lost-found' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Staff: log an item and see what they logged recently
-- ---------------------------------------------------------------------------
create or replace function public.staff_log_found_item(
  p_description text,
  p_category text,
  p_room_id uuid,
  p_found_location text,
  p_storage_location text,
  p_valuable boolean,
  p_notes text default null,
  p_photo_path text default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := public.staff_require();
  v_member public.team_members;
  v_property uuid;
  v_no integer;
begin
  select * into v_member from public.team_members where user_id = (select auth.uid());
  if nullif(btrim(coalesce(p_description, '')), '') is null then
    raise exception 'Describe the item';
  end if;
  if p_room_id is not null then
    select property_id into v_property from public.rooms where id = p_room_id and owner_id = v_owner;
    if v_property is null then
      raise exception 'Room not found';
    end if;
  else
    select coalesce(
      (select default_property_id from public.profiles where id = v_owner and default_property_id is not null
         and exists (select 1 from public.properties where id = default_property_id and owner_id = v_owner)),
      (select id from public.properties where owner_id = v_owner order by created_at limit 1))
      into v_property;
    if v_property is null then
      raise exception 'Your manager has not set up a property yet';
    end if;
  end if;
  if p_photo_path is not null and p_photo_path not like v_owner::text || '/%' then
    raise exception 'Invalid photo';
  end if;

  insert into public.lost_found_items (owner_id, property_id, room_id, description, category, found_location,
    found_by_name, found_by_user_id, storage_location, valuable, notes, photo_path)
  values (v_owner, v_property, p_room_id, left(btrim(p_description), 300),
    case when p_category in ('electronics', 'jewellery', 'money', 'documents', 'clothing', 'bags', 'toiletries', 'toys', 'other') then p_category else 'other' end,
    left(nullif(btrim(coalesce(p_found_location, '')), ''), 120), v_member.display_name, v_member.user_id,
    left(nullif(btrim(coalesce(p_storage_location, '')), ''), 120), coalesce(p_valuable, false),
    left(nullif(btrim(coalesce(p_notes, '')), ''), 1000), p_photo_path)
  returning item_no into v_no;
  return v_no;
end;
$$;

create or replace function public.staff_found_items()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', i.id, 'item_no', i.item_no, 'description', i.description, 'category', i.category,
           'room_number', r.room_number, 'found_location', i.found_location, 'found_at', i.found_at,
           'storage_location', i.storage_location, 'status', i.status) order by i.found_at desc), '[]'::jsonb)
    from public.lost_found_items i
    left join public.rooms r on r.id = i.room_id
   where i.owner_id = public.staff_require()
     and i.found_by_user_id = (select auth.uid())
     and i.found_at > now() - interval '30 days';
$$;

revoke all on function public.staff_log_found_item(text, text, uuid, text, text, boolean, text, text) from public, anon;
revoke all on function public.staff_found_items() from public, anon;
grant execute on function public.staff_log_found_item(text, text, uuid, text, text, boolean, text, text) to authenticated;
grant execute on function public.staff_found_items() to authenticated;
