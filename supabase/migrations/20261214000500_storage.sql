-- =============================================================================
-- OceanX Housekeeping — private storage for payment receipts
-- Files live under "<user id>/<file>"; customers access only their own folder,
-- administrators can read every receipt to verify payments.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-receipts', 'payment-receipts', false, 5242880,
        array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "receipts: upload own"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "receipts: read own or admin"
  on storage.objects for select to authenticated
  using (bucket_id = 'payment-receipts'
         and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));
