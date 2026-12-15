-- =============================================================================
-- Resort cleaning types (customer request): Back to back (BTB), Standby (STB),
-- Audit villa, Show villa and Vacant. New enum values must be committed before
-- they are used, so they are added on their own here; 20261215000200 uses them.
-- =============================================================================
alter type public.task_type add value if not exists 'back_to_back' after 'checkout';
alter type public.task_type add value if not exists 'standby' after 'deep_clean';
alter type public.task_type add value if not exists 'audit' after 'standby';
alter type public.task_type add value if not exists 'show' after 'audit';
alter type public.task_type add value if not exists 'vacant' after 'show';
