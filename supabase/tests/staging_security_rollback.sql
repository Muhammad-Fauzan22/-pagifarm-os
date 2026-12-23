-- Isolated staging only; no actual login or authorization token used here.
-- SQL role and JWT claims simulate Data API role evaluation; all rows rollback.
begin;
do $qa$
begin
 if (select count(*) from public.staff_profiles)<>0 or (select count(*) from public.cash_transactions)<>0 then
  raise exception 'Relational staging baseline changed; abort QA';
 end if;
end $qa$;
insert into public.staff_profiles(id,email,username,full_name,role,is_active,finance_delegated)
values ('00000000-0000-4000-8000-000000000001','rls-owner@test.invalid','rls_owner','QA Owner','OWNER',true,false),
 ('00000000-0000-4000-8000-000000000002','rls-operator@test.invalid','rls_operator','QA Operator','OPERATOR',true,false),
 ('00000000-0000-4000-8000-000000000003','rls-manager@test.invalid','rls_manager','QA Manager','MANAGER',true,false),
 ('00000000-0000-4000-8000-000000000004','rls-delegated@test.invalid','rls_delegated','QA Delegated','MANAGER',true,true),
 ('00000000-0000-4000-8000-000000000005','rls-inactive@test.invalid','rls_inactive','QA Inactive','OWNER',false,false);
insert into public.cash_transactions(id,transaction_code,transaction_date,type,category,description,amount_idr,account_id,approval_status,responsible_id)
values ('10000000-0000-4000-8000-000000000001','QA-ROLLBACK-APPROVED',current_date,'PEMASUKAN','QA','Synthetic only',100,'qa-kas','DISETUJUI','00000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002','QA-ROLLBACK-DRAFT',current_date,'PENGELUARAN','QA','Synthetic only',50,'qa-kas','MENUNGGU','00000000-0000-4000-8000-000000000001');
set local role authenticated;
do $qa$
declare r record; seen integer;
begin
 for r in select * from (values
 ('00000000-0000-4000-8000-000000000001','OWNER',false,2),
 ('00000000-0000-4000-8000-000000000002','OPERATOR',false,0),
 ('00000000-0000-4000-8000-000000000003','MANAGER',false,0),
 ('00000000-0000-4000-8000-000000000004','MANAGER',true,2),
 ('00000000-0000-4000-8000-000000000005',null,false,0)
 ) as x(uid, expected_role, expected_delegate, expected_count) loop
  perform set_config('request.jwt.claims',jsonb_build_object('sub',r.uid,'role','authenticated')::text,true);
  if pagifarm_private.get_active_staff_role() is distinct from r.expected_role or pagifarm_private.is_finance_delegated_manager() is distinct from r.expected_delegate then
   raise assert_failure using message='Scoped role helper mismatch';
  end if;
  select count(*) into seen from public.cash_transactions;
  if seen<>r.expected_count then raise assert_failure using message='Cash RLS visibility mismatch'; end if;
 end loop;
end $qa$;
reset role;
-- Service role bypasses row policy; trigger must still guard approved entries.
set local role service_role;
do $qa$
declare n integer;
begin
 begin update public.cash_transactions set amount_idr=101 where transaction_code='QA-ROLLBACK-APPROVED'; raise assert_failure using message='Approved update unexpectedly allowed'; exception when check_violation then null; end;
 begin delete from public.cash_transactions where transaction_code='QA-ROLLBACK-APPROVED'; raise assert_failure using message='Approved delete unexpectedly allowed'; exception when check_violation then null; end;
 update public.cash_transactions set amount_idr=51 where transaction_code='QA-ROLLBACK-DRAFT'; get diagnostics n=row_count;
 if n<>1 then raise assert_failure using message='Draft update unexpectedly blocked'; end if;
end $qa$;
reset role;
do $qa$
begin
 if has_function_privilege('anon','public.prevent_approved_cash_tx_mutation()','EXECUTE')
 or has_function_privilege('authenticated','public.prevent_approved_cash_tx_mutation()','EXECUTE')
 or to_regprocedure('public.get_active_staff_role()') is not null
 or to_regprocedure('public.is_finance_delegated_manager()') is not null then raise assert_failure using message='External function grants remain'; end if;
end $qa$;
rollback;
select 'PASS five role cases, cash immutability update/delete, draft update and public RPC removal' result,
 (select count(*) from public.staff_profiles) staff_rows,(select count(*) from public.cash_transactions) cash_rows;
