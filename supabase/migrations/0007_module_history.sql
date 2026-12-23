-- Private, read-only historical projections. No public data table or direct auth access.
begin;
create table if not exists pagifarm_import.module_datasets (
 module text not null, code text not null, dataset jsonb not null check (jsonb_typeof(dataset)='object'),
 primary key(module,code)
);
alter table pagifarm_import.module_datasets enable row level security;
revoke all on pagifarm_import.module_datasets from public,anon,authenticated;
grant select on pagifarm_import.module_datasets to service_role;
create or replace function public.pf_module_history(p_module text)
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(dataset order by code),'[]'::jsonb) from pagifarm_import.module_datasets where module=p_module
$$;
revoke all on function public.pf_module_history(text) from public,anon,authenticated;
grant execute on function public.pf_module_history(text) to service_role;
commit;
