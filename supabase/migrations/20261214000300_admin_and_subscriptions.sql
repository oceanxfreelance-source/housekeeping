-- =============================================================================
-- OceanX Housekeeping — administrator functions
-- Admin access is NEVER granted through broad RLS policies (an admin who also
-- uses the app as a customer must only see their own operational data).
-- Instead, every admin capability is a SECURITY DEFINER function that verifies
-- the caller's role on the server before doing anything.
-- =============================================================================

create or replace function public.assert_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
end;
$$;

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
    'total_users', (select count(*) from public.profiles),
    'new_users_30d', (select count(*) from public.profiles where created_at > now() - interval '30 days'),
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
   where p_search is null or p_search = ''
      or p.email ilike '%' || p_search || '%'
      or p.full_name ilike '%' || p_search || '%'
      or coalesce(p.company_name, '') ilike '%' || p_search || '%'
   order by p.created_at desc;
end;
$$;

create or replace function public.admin_user_detail(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  perform public.assert_admin();
  select jsonb_build_object(
    'profile', to_jsonb(p) - 'notifications_generated_at',
    'subscription', (select to_jsonb(s) || jsonb_build_object('effective_status', public.subscription_effective_status(s))
                       from public.subscriptions s where s.user_id = p.id),
    'properties', coalesce((select jsonb_agg(jsonb_build_object(
                      'id', pr.id, 'name', pr.name, 'address', pr.address, 'created_at', pr.created_at,
                      'room_count', (select count(*) from public.rooms r where r.property_id = pr.id))
                      order by pr.created_at)
                    from public.properties pr where pr.owner_id = p.id), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(to_jsonb(ps) order by ps.created_at desc)
                  from public.payment_submissions ps where ps.user_id = p.id), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(to_jsonb(sr) order by sr.created_at desc)
                 from public.subscription_records sr where sr.user_id = p.id), '[]'::jsonb)
  ) into v_result
  from public.profiles p where p.id = p_user_id;

  if v_result is null then
    raise exception 'User not found';
  end if;
  return v_result;
end;
$$;

create or replace function public.admin_list_payments(p_status public.payment_status default null)
returns table (
  id uuid,
  user_id uuid,
  email text,
  full_name text,
  billing_cycle public.billing_cycle,
  amount numeric,
  currency text,
  transfer_reference text,
  paid_on date,
  receipt_path text,
  notes text,
  status public.payment_status,
  admin_notes text,
  reviewed_at timestamptz,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return query
  select ps.id, ps.user_id, p.email, p.full_name, ps.billing_cycle, ps.amount, ps.currency, ps.transfer_reference,
         ps.paid_on, ps.receipt_path, ps.notes, ps.status, ps.admin_notes, ps.reviewed_at, ps.created_at
    from public.payment_submissions ps
    join public.profiles p on p.id = ps.user_id
   where p_status is null or ps.status = p_status
   order by (ps.status = 'submitted') desc, ps.created_at desc;
end;
$$;

-- Activate (or renew) a subscription for one billing period.
-- The new period starts at the later of now() and the current period end, so
-- renewing early never loses paid time.
create or replace function public.admin_activate_subscription(
  p_user_id uuid,
  p_cycle public.billing_cycle,
  p_notes text default null,
  p_payment_id uuid default null
)
returns public.subscriptions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub public.subscriptions;
  v_start timestamptz;
  v_end timestamptz;
  v_amount numeric;
  v_was text;
begin
  perform public.assert_admin();
  select * into v_sub from public.subscriptions where user_id = p_user_id for update;
  if not found then
    insert into public.subscriptions (user_id, status) values (p_user_id, 'pending_payment') returning * into v_sub;
  end if;
  v_was := public.subscription_effective_status(v_sub);

  v_start := case when v_sub.status = 'active' and v_sub.current_period_end > now()
                  then v_sub.current_period_end else now() end;
  v_end := v_start + case when p_cycle = 'annual' then interval '1 year' else interval '1 month' end;

  select case when p_cycle = 'annual' then annual_price else monthly_price end into v_amount
    from public.app_settings where id;

  update public.subscriptions
     set status = 'active',
         billing_cycle = p_cycle,
         current_period_start = case when v_was = 'active' then coalesce(current_period_start, v_start) else v_start end,
         current_period_end = v_end,
         suspended_reason = null
   where id = v_sub.id
  returning * into v_sub;

  insert into public.subscription_records (user_id, action, billing_cycle, amount, period_start, period_end, payment_id, performed_by, notes)
  values (p_user_id, case when v_was = 'active' then 'extended' else 'activated' end, p_cycle, v_amount,
          v_start, v_end, p_payment_id, (select auth.uid()), nullif(btrim(p_notes), ''));

  insert into public.notifications (owner_id, type, title, body, link, dedupe_key)
  values (p_user_id, 'subscription', 'Subscription active',
          'Your OceanX Housekeeping subscription is active until ' || to_char(v_end, 'DD Mon YYYY') || '.',
          '/settings/subscription', 'subscription_active:' || v_sub.id || ':' || extract(epoch from v_end)::bigint)
  on conflict (owner_id, dedupe_key) do nothing;
  return v_sub;
end;
$$;

create or replace function public.admin_extend_subscription(p_user_id uuid, p_days integer, p_notes text default null)
returns public.subscriptions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub public.subscriptions;
  v_from timestamptz;
begin
  perform public.assert_admin();
  if p_days is null or p_days < 1 or p_days > 730 then
    raise exception 'Extension must be between 1 and 730 days';
  end if;
  select * into v_sub from public.subscriptions where user_id = p_user_id for update;
  if not found then
    raise exception 'Subscription not found';
  end if;

  if v_sub.status = 'trialing' and v_sub.trial_ends_at > now() then
    v_from := v_sub.trial_ends_at;
    update public.subscriptions set trial_ends_at = v_from + make_interval(days => p_days)
     where id = v_sub.id returning * into v_sub;
    insert into public.subscription_records (user_id, action, period_start, period_end, performed_by, notes)
    values (p_user_id, 'extended', v_from, v_sub.trial_ends_at, (select auth.uid()),
            coalesce(nullif(btrim(p_notes), ''), 'Trial extended by ' || p_days || ' days'));
  else
    v_from := greatest(coalesce(v_sub.current_period_end, now()), now());
    update public.subscriptions
       set status = case when status = 'suspended' then 'suspended'::public.subscription_status else 'active' end,
           billing_cycle = coalesce(billing_cycle, 'monthly'),
           current_period_start = coalesce(case when current_period_end > now() then current_period_start end, now()),
           current_period_end = v_from + make_interval(days => p_days)
     where id = v_sub.id returning * into v_sub;
    insert into public.subscription_records (user_id, action, billing_cycle, period_start, period_end, performed_by, notes)
    values (p_user_id, 'extended', v_sub.billing_cycle, v_from, v_sub.current_period_end, (select auth.uid()),
            coalesce(nullif(btrim(p_notes), ''), 'Extended by ' || p_days || ' days'));
  end if;
  return v_sub;
end;
$$;

create or replace function public.admin_suspend_subscription(p_user_id uuid, p_reason text)
returns public.subscriptions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub public.subscriptions;
begin
  perform public.assert_admin();
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'A reason is required to suspend a subscription';
  end if;
  update public.subscriptions set status = 'suspended', suspended_reason = left(btrim(p_reason), 500)
   where user_id = p_user_id returning * into v_sub;
  if not found then
    raise exception 'Subscription not found';
  end if;
  insert into public.subscription_records (user_id, action, performed_by, notes)
  values (p_user_id, 'suspended', (select auth.uid()), left(btrim(p_reason), 1000));
  return v_sub;
end;
$$;

create or replace function public.admin_reactivate_subscription(p_user_id uuid, p_notes text default null)
returns public.subscriptions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub public.subscriptions;
begin
  perform public.assert_admin();
  select * into v_sub from public.subscriptions where user_id = p_user_id for update;
  if not found or v_sub.status <> 'suspended' then
    raise exception 'Subscription is not suspended';
  end if;
  update public.subscriptions
     set status = case
                    when current_period_end > now() and billing_cycle is not null then 'active'
                    when trial_ends_at > now() then 'trialing'
                    else 'expired' end::public.subscription_status,
         suspended_reason = null
   where id = v_sub.id returning * into v_sub;
  insert into public.subscription_records (user_id, action, performed_by, notes)
  values (p_user_id, 'reactivated', (select auth.uid()), nullif(btrim(p_notes), ''));
  return v_sub;
end;
$$;

create or replace function public.admin_review_payment(p_payment_id uuid, p_approve boolean, p_notes text default null)
returns public.payment_submissions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payment_submissions;
begin
  perform public.assert_admin();
  select * into v_pay from public.payment_submissions where id = p_payment_id for update;
  if not found then
    raise exception 'Payment submission not found';
  end if;
  if v_pay.status <> 'submitted' then
    raise exception 'This payment has already been reviewed';
  end if;
  if not p_approve and coalesce(btrim(p_notes), '') = '' then
    raise exception 'Please give a reason when rejecting a payment';
  end if;

  update public.payment_submissions
     set status = case when p_approve then 'verified' else 'rejected' end::public.payment_status,
         admin_notes = nullif(btrim(p_notes), ''),
         reviewed_by = (select auth.uid()),
         reviewed_at = now()
   where id = p_payment_id
  returning * into v_pay;

  insert into public.subscription_records (user_id, action, billing_cycle, amount, payment_id, performed_by, notes)
  values (v_pay.user_id, case when p_approve then 'payment_verified' else 'payment_rejected' end,
          v_pay.billing_cycle, v_pay.amount, v_pay.id, (select auth.uid()), nullif(btrim(p_notes), ''));

  if p_approve then
    perform public.admin_activate_subscription(v_pay.user_id, v_pay.billing_cycle,
      'Payment ' || v_pay.transfer_reference || ' verified', v_pay.id);
  else
    insert into public.notifications (owner_id, type, title, body, link, dedupe_key)
    values (v_pay.user_id, 'subscription', 'Payment could not be verified',
            left('Reference ' || v_pay.transfer_reference || ': ' || coalesce(btrim(p_notes), ''), 500),
            '/settings/subscription', 'payment_rejected:' || v_pay.id)
    on conflict (owner_id, dedupe_key) do nothing;
  end if;
  return v_pay;
end;
$$;

-- Marks lapsed subscriptions as expired (optional: schedule with pg_cron).
-- Access checks already use subscription_effective_status(), so this is
-- bookkeeping only.
create or replace function public.expire_subscriptions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with expired as (
    update public.subscriptions
       set status = 'expired'
     where (status = 'active' and current_period_end <= now())
        or (status = 'trialing' and trial_ends_at <= now())
    returning user_id, current_period_end, trial_ends_at
  )
  insert into public.subscription_records (user_id, action, notes)
  select user_id, 'expired', 'Subscription period ended' from expired;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
