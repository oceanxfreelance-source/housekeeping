-- One-off cleanup: remove the throwaway account created while verifying the
-- first production deployment. Matches only that exact test address pattern.
delete from auth.users where email like 'livecheck.%@mailinator.com';
