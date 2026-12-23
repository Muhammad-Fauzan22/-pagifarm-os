-- Captured ACL / schema behavior before Batch 10. Only rollback with explicit approval.
begin;
alter function pagifarm_private.get_active_staff_role() set schema public;
alter function pagifarm_private.is_finance_delegated_manager() set schema public;
drop schema pagifarm_private;
alter function public.prevent_approved_cash_tx_mutation() security definer;
grant execute on function public.prevent_approved_cash_tx_mutation() to public,authenticated,service_role;
notify pgrst,'reload schema';
commit;
