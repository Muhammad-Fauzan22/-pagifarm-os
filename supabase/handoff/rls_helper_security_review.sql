-- Batch 10 staging security candidate; review 91 policy dependencies before applying elsewhere.
-- ALTER FUNCTION ... SET SCHEMA preserves the functions' OIDs and policy dependencies.
-- Dedicated private schema, not an exposed Data API schema. No change to business rows.
begin;
create schema pagifarm_private;
revoke all on schema pagifarm_private from public,anon,authenticated;
grant usage on schema pagifarm_private to authenticated,service_role;
alter function public.get_active_staff_role() set schema pagifarm_private;
alter function public.is_finance_delegated_manager() set schema pagifarm_private;
revoke all on function pagifarm_private.get_active_staff_role(),pagifarm_private.is_finance_delegated_manager() from public,anon;
grant execute on function pagifarm_private.get_active_staff_role(),pagifarm_private.is_finance_delegated_manager() to authenticated,service_role;
-- Pure row trigger has no privileged queries; invoker is sufficient.
alter function public.prevent_approved_cash_tx_mutation() security invoker;
revoke all on function public.prevent_approved_cash_tx_mutation() from public,anon,authenticated;
grant execute on function public.prevent_approved_cash_tx_mutation() to service_role;
notify pgrst,'reload schema';
commit;
