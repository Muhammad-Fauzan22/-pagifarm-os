-- Cadangan harian dan arsip catatan lama. BELUM dijalankan di produksi.
-- Hanya service_role (Edge Function) yang boleh mengakses. Tidak mengubah pf_runtime_state yang sudah ada.
begin;
create table if not exists public.pf_runtime_archive (
 kind text not null check (kind in ('auditLogs','monitoringLogs')),
 id text not null,
 entity_id text not null,
 sort_date text not null,
 data jsonb not null check (jsonb_typeof(data)='object'),
 primary key(kind,id)
);
create index if not exists pf_runtime_archive_lookup on public.pf_runtime_archive(kind,entity_id,sort_date);
create index if not exists pf_runtime_archive_date on public.pf_runtime_archive(kind,sort_date);
create table if not exists public.pf_runtime_backups (
 id bigint generated always as identity primary key,
 day date not null,
 reason text not null check (reason in ('harian','sebelum-pemulihan')),
 version integer not null,
 payload jsonb not null,
 created_at timestamptz not null default now()
);
create unique index if not exists pf_runtime_backups_daily on public.pf_runtime_backups(day) where reason='harian';
alter table public.pf_runtime_archive enable row level security;
alter table public.pf_runtime_backups enable row level security;
revoke all on public.pf_runtime_archive,public.pf_runtime_backups from public,anon,authenticated;
grant select,insert,update,delete on public.pf_runtime_archive,public.pf_runtime_backups to service_role;

-- Simpan, arsip, dan cadangan harian dalam satu transaksi. NULL berarti versi sudah berubah.
create or replace function public.pf_save_runtime(p_expected integer,p_payload jsonb,p_bootstrap_hash text,p_archive jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare v_old public.pf_runtime_state%rowtype; v_day date:=(now() at time zone 'Asia/Jakarta')::date;
begin
 select * into v_old from public.pf_runtime_state where id=1 for update;
 if not found or v_old.version<>p_expected then return null; end if;
 insert into public.pf_runtime_backups(day,reason,version,payload) values(v_day,'harian',v_old.version,v_old.payload)
  on conflict (day) where reason='harian' do nothing;
 delete from public.pf_runtime_backups where reason='harian' and day<v_day
  and id not in (select b.id from public.pf_runtime_backups b where b.reason='harian' order by b.day desc limit 14);
 insert into public.pf_runtime_archive(kind,id,entity_id,sort_date,data)
  select r->>'kind',r->>'id',r->>'entityId',r->>'sortDate',r->'data' from jsonb_array_elements(coalesce(p_archive,'[]'::jsonb)) r
  on conflict (kind,id) do update set entity_id=excluded.entity_id,sort_date=excluded.sort_date,data=excluded.data;
 update public.pf_runtime_state set payload=p_payload,version=p_expected+1,bootstrap_hash=p_bootstrap_hash,updated_at=now() where id=1;
 return p_expected+1;
end $$;

create or replace function public.pf_read_archive(p_kind text,p_entity text,p_from text,p_to text)
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(a.data order by a.sort_date,a.id),'[]'::jsonb) from public.pf_runtime_archive a
 where a.kind=p_kind and (p_entity is null or a.entity_id=p_entity) and (p_from is null or a.sort_date>=p_from) and (p_to is null or a.sort_date<=p_to)
$$;

create or replace function public.pf_backup_status()
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('last',max(created_at),'count',count(*)) from public.pf_runtime_backups where reason='harian'
$$;

create or replace function public.pf_export_backup()
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('version',s.version,'payload',s.payload,
  'archive',(select coalesce(jsonb_agg(jsonb_build_object('kind',a.kind,'data',a.data) order by a.kind,a.sort_date,a.id),'[]'::jsonb) from public.pf_runtime_archive a))
 from public.pf_runtime_state s where s.id=1
$$;

-- Dijalankan administrator, bukan aplikasi. Kondisi sekarang disimpan dulu, dan versi naik supaya semua perangkat memuat ulang.
create or replace function public.pf_restore_backup(p_backup bigint)
returns integer language plpgsql security invoker set search_path='' as $$
declare v_old public.pf_runtime_state%rowtype; v_payload jsonb;
begin
 select * into v_old from public.pf_runtime_state where id=1 for update;
 select payload into v_payload from public.pf_runtime_backups where id=p_backup;
 if v_payload is null then raise exception 'Cadangan tidak ditemukan.'; end if;
 insert into public.pf_runtime_backups(day,reason,version,payload) values((now() at time zone 'Asia/Jakarta')::date,'sebelum-pemulihan',v_old.version,v_old.payload);
 -- Baris yang kembali ada di data utama tidak boleh muncul dua kali.
 delete from public.pf_runtime_archive a using jsonb_array_elements(coalesce(v_payload->'auditLogs','[]'::jsonb)) r where a.kind='auditLogs' and a.id=r->>'id';
 delete from public.pf_runtime_archive a using jsonb_array_elements(coalesce(v_payload->'monitoringLogs','[]'::jsonb)) r where a.kind='monitoringLogs' and a.id=r->>'id';
 update public.pf_runtime_state set payload=v_payload,version=v_old.version+1,updated_at=now() where id=1;
 return v_old.version+1;
end $$;
revoke all on function public.pf_save_runtime(integer,jsonb,text,jsonb),public.pf_read_archive(text,text,text,text),public.pf_backup_status(),public.pf_export_backup(),public.pf_restore_backup(bigint) from public,anon,authenticated;
grant execute on function public.pf_save_runtime(integer,jsonb,text,jsonb),public.pf_read_archive(text,text,text,text),public.pf_backup_status(),public.pf_export_backup(),public.pf_restore_backup(bigint) to service_role;
commit;
