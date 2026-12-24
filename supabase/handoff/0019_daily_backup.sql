-- Langkah 1.1: cadangan harian otomatis. KANDIDAT, jalankan hanya dengan izin Muhammad.
-- Hanya membaca public.pf_runtime_state. Salinan disimpan di skema terpisah yang tidak bisa dibuka aplikasi.
-- Batasan: salinan berada di database yang sama. Salinan luar dibuat Pemilik lewat Pengaturan > Unduh cadangan.
begin;
create schema pagifarm_backup;
revoke all on schema pagifarm_backup from public, anon, authenticated, service_role;

create table pagifarm_backup.snapshot (
 id bigint generated always as identity primary key,
 kind text not null default 'harian' check (kind in ('harian','sebelum_pulih')),
 day date not null,
 taken_at timestamptz not null default now(),
 source_version integer not null,
 payload jsonb not null,
 checksum text not null,
 counts jsonb not null,
 verified_at timestamptz
);
create unique index snapshot_satu_per_hari on pagifarm_backup.snapshot(day) where kind='harian';
alter table pagifarm_backup.snapshot enable row level security;
revoke all on pagifarm_backup.snapshot from public, anon, authenticated, service_role;

create function pagifarm_backup.count_rows(p jsonb) returns jsonb language sql immutable set search_path='' as $$
 select coalesce(jsonb_object_agg(e.key,case when jsonb_typeof(e.value)='array' then jsonb_array_length(e.value) else 1 end),'{}'::jsonb) from jsonb_each(p) e
$$;

-- Latihan pemulihan: isi salinan ke tabel sementara berbentuk sama, lalu cocokkan sidik dan jumlah catatannya.
create function pagifarm_backup.rehearse(p_id bigint) returns boolean language plpgsql set search_path='' as $$
declare s pagifarm_backup.snapshot%rowtype; r jsonb; ok boolean;
begin
 select * into s from pagifarm_backup.snapshot where id=p_id;
 if not found then return false; end if;
 drop table if exists pg_temp.pf_latihan;
 create temp table pf_latihan (like public.pf_runtime_state including constraints) on commit drop;
 insert into pg_temp.pf_latihan(id,version,payload,updated_at) values(1,s.source_version,s.payload,now());
 select payload into r from pg_temp.pf_latihan where id=1;
 ok:=md5(r::text)=s.checksum and pagifarm_backup.count_rows(r)=s.counts;
 update pagifarm_backup.snapshot set verified_at=case when ok then now() end where id=p_id;
 return ok;
end $$;

create function pagifarm_backup.take() returns bigint language plpgsql set search_path='' as $$
declare v_id bigint; v_today date:=(now() at time zone 'Asia/Jakarta')::date;
begin
 insert into pagifarm_backup.snapshot(day,source_version,payload,checksum,counts)
 select v_today,version,payload,md5(payload::text),pagifarm_backup.count_rows(payload) from public.pf_runtime_state where id=1
 on conflict (day) where kind='harian' do update set taken_at=now(),source_version=excluded.source_version,payload=excluded.payload,checksum=excluded.checksum,counts=excluded.counts,verified_at=null
 returning id into v_id;
 if v_id is null then raise exception 'Data sumber tidak ditemukan'; end if;
 if not pagifarm_backup.rehearse(v_id) then raise exception 'Salinan tidak cocok dengan data asli'; end if;
 -- Simpan 14 hari terakhir dan salinan pertama tiap bulan selama 6 bulan.
 delete from pagifarm_backup.snapshot d where d.kind='harian' and d.day<=v_today-14
  and not (d.day>v_today-interval '6 months' and d.day=(select min(m.day) from pagifarm_backup.snapshot m where m.kind='harian' and date_trunc('month',m.day)=date_trunc('month',d.day)));
 return v_id;
end $$;

-- Pemulihan sungguhan. Tidak diberikan ke peran mana pun: hanya dijalankan administrator atas izin.
create function pagifarm_backup.restore(p_id bigint,p_expected_version integer) returns integer language plpgsql set search_path='' as $$
declare s pagifarm_backup.snapshot%rowtype; v integer;
begin
 if not pagifarm_backup.rehearse(p_id) then raise exception 'Salinan tidak lolos pemeriksaan'; end if;
 select * into s from pagifarm_backup.snapshot where id=p_id;
 select version into v from public.pf_runtime_state where id=1 for update;
 if v is distinct from p_expected_version then raise exception 'Data sudah berubah. Periksa ulang sebelum memulihkan.'; end if;
 insert into pagifarm_backup.snapshot(kind,day,source_version,payload,checksum,counts)
 select 'sebelum_pulih',(now() at time zone 'Asia/Jakarta')::date,version,payload,md5(payload::text),pagifarm_backup.count_rows(payload) from public.pf_runtime_state where id=1;
 update public.pf_runtime_state set payload=s.payload,version=v+1,updated_at=now() where id=1;
 return v+1;
end $$;
revoke all on all functions in schema pagifarm_backup from public, anon, authenticated, service_role;

-- Dibaca kartu Cadangan di Pengaturan. Hanya Pemilik aktif, dan tidak pernah mengirim isi cadangan.
create function public.pf_backup_status() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.pf_runtime_state s cross join lateral jsonb_array_elements(s.payload->'staff') u
  where s.id=1 and u->>'id'=auth.uid()::text and u->>'role'='OWNER' and u->>'isActive'='true' and coalesce(u->>'mustChangePassword','false')<>'true')
 then raise exception 'Akses ditolak' using errcode='42501'; end if;
 return (select jsonb_build_object('total',count(*),'oldestDay',min(day),'latest',(
   select jsonb_build_object('takenAt',l.taken_at,'verifiedAt',l.verified_at,'records',(select coalesce(sum(c.value::bigint),0) from jsonb_each_text(l.counts) c))
   from pagifarm_backup.snapshot l where l.kind='harian' order by l.day desc limit 1)) from pagifarm_backup.snapshot where kind='harian');
end $$;
revoke all on function public.pf_backup_status() from public, anon, service_role;
grant execute on function public.pf_backup_status() to authenticated;
commit;

-- == JADWAL ==
create extension if not exists pg_cron;
-- 19.00 UTC = 02.00 WIB.
select cron.schedule('pagifarm-cadangan-harian','0 19 * * *','select pagifarm_backup.take()');
select pagifarm_backup.take();
-- Batal: select cron.unschedule('pagifarm-cadangan-harian'); drop function public.pf_backup_status(); drop schema pagifarm_backup cascade;
