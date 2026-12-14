-- Free trial for new sign-ups: 7 days (was 14). Existing trials keep their dates.
alter table public.app_settings alter column trial_days set default 7;
update public.app_settings set trial_days = 7 where trial_days = 14;
