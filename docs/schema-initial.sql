
create schema if not exists farm_private;
revoke all on schema farm_private from public, anon, authenticated;
grant usage on schema farm_private to authenticated;
create table public.staff_profiles (
 user_id uuid primary key references auth.users(id) on delete restrict,
 full_name text not null check(length(trim(full_name))>0),
 role text not null check(role in ('owner','manager','operator','marketing','finance')),
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create function farm_private.staff_role() returns text language sql stable security definer set search_path='' as $$
 select p.role from public.staff_profiles p where p.user_id=(select auth.uid()) and p.active
$$;
revoke all on function farm_private.staff_role() from public,anon,authenticated;
grant execute on function farm_private.staff_role() to authenticated;
create table public.growing_areas(
 id uuid primary key default gen_random_uuid(), code text not null unique, name text not null,
 zone text, installation_type text, capacity integer check(capacity>0),
 verified boolean not null default false, active boolean not null default true,
 created_at timestamptz not null default now()
);
create table public.crop_varieties(
 id uuid primary key default gen_random_uuid(), crop_name text not null, variety text not null default 'Umum',
 harvest_days integer check(harvest_days>0), age_basis text check(age_basis in ('semai','pindah_tanam')),
 target_weight_g numeric(10,2) check(target_weight_g>0),
 survival_pct numeric(5,2) check(survival_pct between 0 and 100),
 loss_pct numeric(5,2) check(loss_pct between 0 and 100),
 verified boolean not null default false, active boolean not null default true,
 unique(crop_name,variety)
);
create table public.planting_cycles(
 id uuid primary key default gen_random_uuid(), batch_code text not null unique,
 area_id uuid not null references public.growing_areas(id),
 crop_id uuid not null references public.crop_varieties(id),
 sow_date date not null, transplant_date date, seeds_sown integer check(seeds_sown>=0),
 surviving_seedlings integer check(surviving_seedlings>=0), transplanted integer check(transplanted>=0),
 harvest_days integer check(harvest_days>0), age_basis text check(age_basis in ('semai','pindah_tanam')),
 target_weight_g numeric(10,2) check(target_weight_g>0),
 survival_pct numeric(5,2) check(survival_pct between 0 and 100),
 loss_pct numeric(5,2) check(loss_pct between 0 and 100),
 estimated_harvest_date date generated always as(case age_basis when 'semai' then sow_date+harvest_days when 'pindah_tanam' then transplant_date+harvest_days else null end) stored,
 estimated_net_kg numeric(14,3) generated always as(round(transplanted*survival_pct/100*target_weight_g/1000*(1-loss_pct/100),3)) stored,
 status text not null default 'penyemaian' check(status in ('penyemaian','pembibitan','pindah_tanam','pertumbuhan','mendekati_panen','siap_panen','selesai','gagal')),
 pic uuid references public.staff_profiles(user_id), notes text, created_by uuid default auth.uid() references public.staff_profiles(user_id),
 created_at timestamptz not null default now(), archived_at timestamptz,
 check(transplant_date is null or transplant_date>=sow_date),
 check(surviving_seedlings is null or seeds_sown is null or surviving_seedlings<=seeds_sown),
 check(transplanted is null or surviving_seedlings is null or transplanted<=surviving_seedlings)
);
create table public.monitoring_logs(
 id uuid primary key default gen_random_uuid(), area_id uuid not null references public.growing_areas(id),
 inspection_date date not null, shift text not null check(shift in ('pagi','sore')),
 ph numeric(4,2) check(ph between 0 and 14), ppm numeric(10,2) check(ppm>=0), ec_ms_cm numeric(10,3) check(ec_ms_cm>=0),
 water_temp_c numeric(5,2), clean_area boolean, tidy_gully boolean, pump_status text not null check(pump_status in ('lancar','tersumbat','mati','lainnya')),
 crop_condition text not null, notes text, created_by uuid not null default auth.uid() references public.staff_profiles(user_id),
 created_at timestamptz not null default now(), unique(area_id,inspection_date,shift)
);
create table public.harvest_records(
 id uuid primary key default gen_random_uuid(), planting_id uuid not null references public.planting_cycles(id),
 harvest_date date not null, plants_harvested integer not null check(plants_harvested>=0),
 gross_kg numeric(12,3) not null check(gross_kg>=0), saleable_kg numeric(12,3) not null check(saleable_kg>=0),
 reject_kg numeric(12,3) not null check(reject_kg>=0), loss_kg numeric(12,3) not null check(loss_kg>=0),
 grade text, notes text, created_by uuid not null default auth.uid() references public.staff_profiles(user_id),
 created_at timestamptz not null default now(), check(gross_kg=saleable_kg+reject_kg+loss_kg)
);
create table public.incidents(
 id uuid primary key default gen_random_uuid(), area_id uuid not null references public.growing_areas(id),
 detected_at timestamptz not null default now(), category text not null, title text not null, description text,
 suspected_cause text, risk text not null check(risk in ('rendah','sedang','tinggi')),
 affected_plants integer check(affected_plants>=0), assigned_to uuid references public.staff_profiles(user_id),
 corrective_action text, due_date date, resolved_at timestamptz,
 status text not null default 'baru' check(status in ('baru','pemeriksaan','penanganan','menunggu','selesai')),
 created_by uuid not null default auth.uid() references public.staff_profiles(user_id),
 created_at timestamptz not null default now(), check(status<>'selesai' or resolved_at is not null)
);
create table public.incident_history(
 id uuid primary key default gen_random_uuid(), incident_id uuid not null references public.incidents(id),
 previous_status text, new_status text not null, note text,
 changed_by uuid references public.staff_profiles(user_id), changed_at timestamptz not null default now()
);
create function farm_private.record_incident_history() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  insert into public.incident_history(incident_id,new_status,note,changed_by) values(new.id,new.status,new.corrective_action,auth.uid());
 elsif old.status is distinct from new.status or old.corrective_action is distinct from new.corrective_action then
  insert into public.incident_history(incident_id,previous_status,new_status,note,changed_by) values(new.id,old.status,new.status,new.corrective_action,auth.uid());
 end if;
 return new;
end;
$$;
revoke all on function farm_private.record_incident_history() from public,anon,authenticated;
create trigger record_incident_history after insert or update on public.incidents for each row execute function farm_private.record_incident_history();
create table public.cash_transactions(
 id uuid primary key default gen_random_uuid(), transaction_date date not null,
 flow text not null check(flow in ('masuk','keluar')),
 category text not null, description text not null, amount_idr numeric(16,2) not null check(amount_idr>0),
 funding_source text, payment_method text, source_ref text unique,
 created_by uuid not null default auth.uid() references public.staff_profiles(user_id),
 created_at timestamptz not null default now(), voided_at timestamptz
);
create index planting_area_idx on public.planting_cycles(area_id);
create index planting_crop_idx on public.planting_cycles(crop_id);
create index planting_harvest_date_idx on public.planting_cycles(estimated_harvest_date);
create index harvest_planting_idx on public.harvest_records(planting_id);
create index harvest_date_idx on public.harvest_records(harvest_date);
create index incident_area_idx on public.incidents(area_id);
create index incident_history_id_idx on public.incident_history(incident_id);
create index cash_date_idx on public.cash_transactions(transaction_date);
do $$
declare t text; 
begin
 foreach t in array array['staff_profiles','growing_areas','crop_varieties','planting_cycles','monitoring_logs','harvest_records','incidents','incident_history','cash_transactions'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from public, anon, authenticated',t);
  execute format('grant select on table public.%I to authenticated',t);
  execute format('grant select,insert,update,delete on table public.%I to service_role',t);
 end loop;
 foreach t in array array['growing_areas','crop_varieties','planting_cycles','monitoring_logs','harvest_records','incidents','cash_transactions'] loop
  execute format('grant insert,update on table public.%I to authenticated',t);
 end loop;
end$$;
create policy staff_self_or_management on public.staff_profiles for select to authenticated using ((select farm_private.staff_role()) is not null and (user_id=(select auth.uid()) or (select farm_private.staff_role()) in ('owner','manager')));
do $$
declare t text; 
begin
 foreach t in array array['growing_areas','crop_varieties'] loop
  execute format('create policy read_master on public.%I for select to authenticated using ((select farm_private.staff_role()) is not null)',t);
  execute format('create policy insert_master on public.%I for insert to authenticated with check ((select farm_private.staff_role()) in (''owner'',''manager''))',t);
  execute format('create policy update_master on public.%I for update to authenticated using ((select farm_private.staff_role()) in (''owner'',''manager'')) with check ((select farm_private.staff_role()) in (''owner'',''manager''))',t);
 end loop;
 foreach t in array array['planting_cycles','monitoring_logs','harvest_records','incidents'] loop
  execute format('create policy read_operations on public.%I for select to authenticated using ((select farm_private.staff_role()) in (''owner'',''manager'',''operator''))',t);
  execute format('create policy insert_operations on public.%I for insert to authenticated with check ((select farm_private.staff_role()) in (''owner'',''manager'',''operator'') and created_by=(select auth.uid()))',t);
  execute format('create policy update_operations on public.%I for update to authenticated using ((select farm_private.staff_role()) in (''owner'',''manager'')) with check ((select farm_private.staff_role()) in (''owner'',''manager''))',t);
 end loop;
end$$;
create policy read_incident_history on public.incident_history for select to authenticated using ((select farm_private.staff_role()) in ('owner','manager','operator'));
create policy read_cash on public.cash_transactions for select to authenticated using ((select farm_private.staff_role()) in ('owner','finance'));
create policy insert_cash on public.cash_transactions for insert to authenticated with check ((select farm_private.staff_role()) in ('owner','finance') and created_by=(select auth.uid()));
create policy update_cash on public.cash_transactions for update to authenticated using ((select farm_private.staff_role())='owner') with check ((select farm_private.staff_role())='owner');

