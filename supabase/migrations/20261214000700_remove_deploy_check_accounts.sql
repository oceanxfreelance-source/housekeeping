-- One-off cleanup of throwaway accounts used to verify production deployments.
-- Only matches the reserved test domain (.invalid can never be a real address).
do $$
begin
  delete from storage.objects
   where bucket_id = 'payment-receipts'
     and split_part(name, '/', 1) in (select id::text from auth.users where email like '%@deploycheck.invalid');
exception when others then
  raise notice 'receipt cleanup skipped: %', sqlerrm;
end $$;

delete from auth.users where email like '%@deploycheck.invalid';
