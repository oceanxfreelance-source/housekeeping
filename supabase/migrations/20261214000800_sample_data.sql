-- =============================================================================
-- OceanX Housekeeping — optional sample data for new accounts
--
-- load_sample_data() creates a clearly labelled sample property for the
-- CALLING user so they can explore every screen immediately. It runs as the
-- user (SECURITY INVOKER): RLS, constraints and every business-rule trigger
-- apply exactly as they do for real data. Cleaning timestamps are never
-- fabricated — only stays (whose check-in/out times are user-recordable) carry
-- past times; cleaning durations appear once the user actually starts and
-- completes tasks.
--
-- remove_sample_data() deletes everything the loader created.
-- =============================================================================

create or replace function public.load_sample_data()
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tz text;
  d date;
  v_prop uuid;
  r uuid[] := '{}';
  g uuid[] := '{}';
  v_id uuid;
  v_task uuid;
  i int;
  k constant text := 'Sample data — remove it from the dashboard when you are ready.';
  kg constant text := 'Sample guest';
  names text[] := array['Aminath Shifa', 'Mohamed Rasheed', 'Sophie Laurent', 'Hiroshi Tanaka', 'Fathimath Nisha',
                        'Liam O''Connor', 'Priya Sharma', 'Ibrahim Naseer', 'Elena Rossi', 'Hassan Ali'];
  phones text[] := array['+960 777 1201', '+960 799 4410', '+33 6 12 34 56 78', '+81 90 1234 5678', '+960 765 3320',
                         '+353 87 123 4567', '+91 98765 43210', '+960 742 8890', '+39 333 123 4567', '+960 911 2045'];
  countries text[] := array['Maldives', 'Maldives', 'France', 'Japan', 'Maldives', 'Ireland', 'India', 'Maldives', 'Italy', 'Maldives'];
  types text[] := array['Deluxe', 'Standard', 'Standard', 'Family', 'Deluxe', 'Standard', 'Suite', 'Standard'];
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if exists (select 1 from public.properties where owner_id = v_uid and notes = k) then
    raise exception 'Sample data is already loaded' using errcode = 'P0001';
  end if;

  select coalesce(p.timezone, 'Indian/Maldives') into v_tz from public.profiles p where p.id = v_uid;
  if not public.is_valid_timezone(v_tz) then v_tz := 'Indian/Maldives'; end if;
  d := public.local_today(v_tz);

  insert into public.properties (name, address, contact_number, timezone, notes)
  values ('Coral Guesthouse (Sample)', 'Majeedhee Magu, Malé', '+960 330 0000', v_tz, k)
  returning id into v_prop;

  for i in 1..8 loop
    insert into public.rooms (property_id, room_number, room_type, capacity, notes)
    values (v_prop, (100 + i)::text, types[i], case when types[i] in ('Family', 'Suite') then 4 else 2 end, null)
    returning id into v_id;
    r := r || v_id;
  end loop;

  for i in 1..10 loop
    insert into public.guests (full_name, phone, country, notes)
    values (names[i], phones[i], countries[i], kg)
    returning id into v_id;
    g := g || v_id;
  end loop;

  -- Completed stays over the last few weeks (history, reports, occupancy).
  -- Created checked-in at their real arrival time, then checked out.
  declare
    hist int[][] := array[
      -- room, guest, arrival offset, nights
      [1, 3, -20, 4], [2, 4, -14, 4], [3, 6, -25, 4], [3, 7, -9, 4], [5, 9, -12, 4],
      [6, 2, -18, 5], [8, 10, -15, 4], [4, 8, -11, 5], [7, 1, -16, 6]
    ];
    h int[];
  begin
    foreach h slice 1 in array hist loop
      insert into public.stays (property_id, room_id, guest_id, number_of_guests, arrival_date, expected_checkout_date, status, checked_in_at, notes)
      values (v_prop, r[h[1]], g[h[2]], 2, d + h[3], d + h[3] + h[4], 'checked_in',
              ((d + h[3])::timestamp + time '14:20') at time zone v_tz, null)
      returning id into v_id;
      update public.stays
         set status = 'checked_out',
             actual_checkout_at = ((d + h[3] + h[4])::timestamp + time '11:40') at time zone v_tz
       where id = v_id;
    end loop;
  end;

  -- Guests in house now.
  insert into public.stays (property_id, room_id, guest_id, number_of_guests, arrival_date, expected_checkout_date, status, checked_in_at, notes)
  values
    (v_prop, r[1], g[1], 2, d - 2, d + 3, 'checked_in', ((d - 2)::timestamp + time '14:05') at time zone v_tz, null),
    (v_prop, r[3], g[2], 1, d - 1, d + 4, 'checked_in', ((d - 1)::timestamp + time '15:30') at time zone v_tz, null),
    (v_prop, r[4], g[5], 3, d - 4, d,     'checked_in', ((d - 4)::timestamp + time '13:50') at time zone v_tz, 'Late checkout requested'),
    (v_prop, r[6], g[3], 2, d - 3, d + 2, 'checked_in', ((d - 3)::timestamp + time '16:10') at time zone v_tz, null);

  -- Room 102: guest checked out today -> cleaning task waiting.
  insert into public.stays (property_id, room_id, guest_id, number_of_guests, arrival_date, expected_checkout_date, status, checked_in_at, notes)
  values (v_prop, r[2], g[6], 2, d - 3, d, 'checked_in', ((d - 3)::timestamp + time '14:40') at time zone v_tz, null)
  returning id into v_id;
  perform public.check_out_stay(v_id, true, 'Mariyam', 'high'::public.task_priority, 'Next guest arrives in two days');

  -- Room 107: checked out, cleaning has just been started (live timer).
  insert into public.stays (property_id, room_id, guest_id, number_of_guests, arrival_date, expected_checkout_date, status, checked_in_at, notes)
  values (v_prop, r[7], g[4], 2, d - 5, d, 'checked_in', ((d - 5)::timestamp + time '15:00') at time zone v_tz, null)
  returning id into v_id;
  v_task := public.check_out_stay(v_id, true, 'Ahmed', 'normal'::public.task_priority, null);
  if v_task is not null then
    perform public.start_cleaning(v_task);
  end if;

  -- Room 105: guest arriving today, room prepared.
  insert into public.stays (property_id, room_id, guest_id, number_of_guests, arrival_date, expected_checkout_date, status, notes)
  values (v_prop, r[5], g[7], 2, d, d + 3, 'reserved', 'Airport transfer at 13:00');

  -- Upcoming reservations.
  insert into public.stays (property_id, room_id, guest_id, number_of_guests, arrival_date, expected_checkout_date, status, notes)
  values
    (v_prop, r[2], g[8], 2, d + 2, d + 6, 'reserved', null),
    (v_prop, r[1], g[9], 2, d + 5, d + 8, 'reserved', null),
    (v_prop, r[6], g[10], 1, d + 4, d + 7, 'reserved', null),
    (v_prop, r[3], g[4], 2, d + 6, d + 9, 'reserved', null);

  -- Room 108: out of service for maintenance.
  insert into public.maintenance_records (property_id, room_id, title, description, priority)
  values (v_prop, r[8], 'Air conditioner not cooling', 'Guest reported weak cooling. Technician booked.', 'high');
  update public.rooms set out_of_service = true, maintenance_notes = 'AC repair in progress' where id = r[8];

  -- Rooms whose earlier guests left long ago were cleaned since: mark ready.
  perform public.mark_system_change(true);
  update public.rooms set housekeeping_status = 'clean'
   where id = any (array[r[1], r[3], r[4], r[5], r[6], r[8]]);
  perform public.mark_system_change(false);

  return v_prop;
end;
$$;

create or replace function public.remove_sample_data()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  delete from public.properties where owner_id = v_uid and notes = 'Sample data — remove it from the dashboard when you are ready.';
  delete from public.guests g
   where g.owner_id = v_uid and g.notes = 'Sample guest'
     and not exists (select 1 from public.stays s where s.guest_id = g.id);
  update public.profiles set default_property_id = null
   where id = v_uid and default_property_id is not null
     and not exists (select 1 from public.properties p where p.id = default_property_id);
end;
$$;

revoke all on function public.load_sample_data() from public, anon;
revoke all on function public.remove_sample_data() from public, anon;
grant execute on function public.load_sample_data() to authenticated;
grant execute on function public.remove_sample_data() to authenticated;
