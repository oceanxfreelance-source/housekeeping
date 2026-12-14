-- =============================================================================
-- OceanX Admin (admin.oceanx.app) manages Housekeeping server-to-server.
-- Its calls arrive through /api/platform, which checks a shared secret and then
-- uses the service-role key. Here the admin functions accept that role as well
-- as a signed-in Housekeeping administrator. Every other caller is refused.
-- The service-role key never leaves the server.
-- =============================================================================

create or replace function public.assert_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin()
     and coalesce((select auth.jwt() ->> 'role'), '') <> 'service_role' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
end;
$$;

-- Normal users (anon / authenticated) still cannot get past assert_admin();
-- the service role needs to be able to call the functions.
grant execute on function
  public.admin_overview(),
  public.admin_list_users(text),
  public.admin_user_detail(uuid),
  public.admin_list_payments(public.payment_status),
  public.admin_activate_subscription(uuid, public.billing_cycle, text, uuid),
  public.admin_extend_subscription(uuid, integer, text),
  public.admin_suspend_subscription(uuid, text),
  public.admin_reactivate_subscription(uuid, text),
  public.admin_review_payment(uuid, boolean, text)
to service_role;
