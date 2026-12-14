-- Plan price: MVR 99 / month, MVR 990 / year (two months free).
-- Only replaces the original launch defaults, never prices an admin has edited.
alter table public.app_settings alter column monthly_price set default 99;
alter table public.app_settings alter column annual_price set default 990;
update public.app_settings set monthly_price = 99, annual_price = 990
 where monthly_price = 149 and annual_price = 1490;

-- Public, read-only pricing for the marketing page (no bank or support details).
create or replace function public.public_pricing()
returns table (plan_name text, currency text, monthly_price numeric, annual_price numeric, trial_days smallint)
language sql
stable
security definer
set search_path = ''
as $$
  select s.plan_name, s.currency, s.monthly_price, s.annual_price, s.trial_days
    from public.app_settings s
   where s.id;
$$;
revoke all on function public.public_pricing() from public;
grant execute on function public.public_pricing() to anon, authenticated;
