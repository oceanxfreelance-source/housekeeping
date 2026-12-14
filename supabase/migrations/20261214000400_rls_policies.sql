-- =============================================================================
-- OceanX Housekeeping — Row Level Security
-- Every customer table is isolated by owner. Nothing is readable by `anon`.
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.properties enable row level security;
alter table public.rooms enable row level security;
alter table public.guests enable row level security;
alter table public.stays enable row level security;
alter table public.housekeeping_tasks enable row level security;
alter table public.maintenance_records enable row level security;
alter table public.activity_log enable row level security;
alter table public.notifications enable row level security;
alter table public.app_settings enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payment_submissions enable row level security;
alter table public.subscription_records enable row level security;

-- Anonymous visitors get nothing from the public schema.
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, public;
grant execute on function public.is_valid_timezone(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Owner-scoped operational tables
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['properties', 'rooms', 'guests', 'stays', 'housekeeping_tasks', 'maintenance_records']
  loop
    execute format('create policy "%1$s: read own" on public.%1$I for select to authenticated using (owner_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: insert own" on public.%1$I for insert to authenticated with check (owner_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: update own" on public.%1$I for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: delete own" on public.%1$I for delete to authenticated using (owner_id = (select auth.uid()))', t);
  end loop;
end;
$$;

-- Activity history is append-only.
create policy "activity: read own" on public.activity_log
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "activity: insert own" on public.activity_log
  for insert to authenticated with check (owner_id = (select auth.uid()));
revoke update, delete on public.activity_log from authenticated;

-- Notifications
create policy "notifications: read own" on public.notifications
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "notifications: insert own" on public.notifications
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "notifications: update own" on public.notifications
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "notifications: delete own" on public.notifications
  for delete to authenticated using (owner_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Subscription data: customers can read their own, never modify status.
-- ---------------------------------------------------------------------------
create policy "app_settings: read" on public.app_settings
  for select to authenticated using (true);
create policy "app_settings: admin update" on public.app_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "subscriptions: read own" on public.subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.subscriptions from authenticated;

create policy "payments: read own" on public.payment_submissions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "payments: submit own" on public.payment_submissions
  for insert to authenticated with check (user_id = (select auth.uid()) and status = 'submitted');
revoke update, delete on public.payment_submissions from authenticated;

create policy "subscription_records: read own" on public.subscription_records
  for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.subscription_records from authenticated;

-- ---------------------------------------------------------------------------
-- Function privileges for signed-in users
-- ---------------------------------------------------------------------------
grant execute on function
  public.local_today(text),
  public.is_admin(),
  public.override_room_status(uuid, public.housekeeping_state, text),
  public.check_in_stay(uuid, boolean),
  public.check_out_stay(uuid, boolean, text, public.task_priority, text),
  public.start_cleaning(uuid),
  public.complete_cleaning(uuid, text),
  public.cancel_cleaning(uuid),
  public.dashboard_summary(uuid),
  public.report_occupancy(date, date, uuid, uuid),
  public.generate_notifications(boolean),
  public.subscription_effective_status(public.subscriptions),
  public.my_subscription(),
  public.admin_overview(),
  public.admin_list_users(text),
  public.admin_user_detail(uuid),
  public.admin_list_payments(public.payment_status),
  public.admin_activate_subscription(uuid, public.billing_cycle, text, uuid),
  public.admin_extend_subscription(uuid, integer, text),
  public.admin_suspend_subscription(uuid, text),
  public.admin_reactivate_subscription(uuid, text),
  public.admin_review_payment(uuid, boolean, text)
to authenticated;

-- Internal helpers are executed from triggers/functions only.
grant execute on function
  public.log_activity(text, uuid, text, text, uuid, uuid, jsonb, uuid),
  public.notify_owner(uuid, text, text, text, text, uuid, text),
  public.mark_system_change(boolean),
  public.assert_admin(),
  public.set_updated_at()
to authenticated;

-- Supabase Auth must be able to run the signup trigger.
grant execute on function public.handle_new_user(), public.handle_user_email_change() to supabase_auth_admin;
