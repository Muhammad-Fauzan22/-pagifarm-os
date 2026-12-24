-- Langkah 3.8: pemberitahuan sampai ke HP walau aplikasi tertutup. Berdiri sendiri: hanya membaca pf_runtime_state.
-- Alamat perangkat dan kunci tanda tangan ada di skema tertutup; hanya Edge Function pagifarm-push yang memakainya.
begin;
create schema pagifarm_push;
revoke all on schema pagifarm_push from public, anon, authenticated, service_role;
create table pagifarm_push.config(id smallint primary key default 1 check(id=1),function_url text,public_key text,private_key jsonb);
insert into pagifarm_push.config default values;
create table pagifarm_push.device(
 endpoint text primary key check(length(endpoint)<=1000),user_id text not null,p256dh text not null check(length(p256dh)<=120),auth text not null check(length(auth)<=40),
 label text not null default '' check(length(label)<=60),created_at timestamptz not null default now());
create index device_user on pagifarm_push.device(user_id);
create table pagifarm_push.sent(key text primary key,at timestamptz not null default now());
alter table pagifarm_push.config enable row level security;
alter table pagifarm_push.device enable row level security;
alter table pagifarm_push.sent enable row level security;
revoke all on all tables in schema pagifarm_push from public, anon, authenticated, service_role;

-- Pemberitahuan satu jam terakhir yang waktunya sudah tiba dan belum pernah dikirim. Yang lebih lama tidak lagi mendesak.
create function pagifarm_push.due() returns table(key text,n jsonb) language sql stable set search_path='' as $$
 select (x.n->>'id')||'@'||x.at,x.n from (
  select n,coalesce(nullif(n->>'scheduledAt',''),n->>'createdAt') at,s.payload from public.pf_runtime_state s,
   lateral jsonb_array_elements(case when jsonb_typeof(s.payload->'notifications')='array' then s.payload->'notifications' else '[]'::jsonb end) n where s.id=1) x
 where x.at ~ '^\d{4}-\d\d-\d\dT' and x.at::timestamptz<=now() and x.at::timestamptz>now()-interval '1 hour' and coalesce(x.n->>'cancelledAt','')=''
  and not exists(select 1 from pagifarm_push.sent d where d.key=(x.n->>'id')||'@'||x.at)
  and not (coalesce(x.n->>'scheduledAt','')<>'' and exists(select 1 from jsonb_array_elements(coalesce(x.payload->'tasks','[]'::jsonb)) t where t->>'id'=x.n->>'taskId' and t->>'status' in ('SELESAI','DIBATALKAN')))
$$;

create function public.pf_push_keys(p_public text,p_private jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb;
begin
 update pagifarm_push.config set public_key=p_public,private_key=p_private where id=1 and public_key is null and p_public is not null;
 select jsonb_build_object('publicKey',public_key,'privateKey',private_key) into r from pagifarm_push.config where id=1;
 return r;
end $$;
create function public.pf_push_save(p_user text,p_endpoint text,p_p256dh text,p_auth text,p_label text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.pf_runtime_state s,lateral jsonb_array_elements(s.payload->'staff') u where s.id=1 and u->>'id'=p_user and u->>'isActive'='true') then raise exception 'Akses ditolak' using errcode='42501'; end if;
 insert into pagifarm_push.device(endpoint,user_id,p256dh,auth,label) values(p_endpoint,p_user,p_p256dh,p_auth,p_label)
 on conflict(endpoint) do update set user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,label=excluded.label,created_at=now();
 delete from pagifarm_push.device where endpoint in(select endpoint from pagifarm_push.device where user_id=p_user order by created_at desc offset 10);
end $$;
-- p_user kosong dipakai pengirim untuk membuang alamat yang sudah mati.
create function public.pf_push_remove(p_user text,p_endpoints text[]) returns void language sql security definer set search_path='' as $$
 delete from pagifarm_push.device where endpoint=any(p_endpoints) and (p_user is null or user_id=p_user)
$$;
create function public.pf_push_mine(p_user text,p_endpoint text) returns jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(d)-'user_id' from pagifarm_push.device d where user_id=p_user and endpoint=p_endpoint
$$;
-- Menandai dan mengambil dalam satu langkah, jadi dua panggilan bersamaan tidak mengirim dua kali.
create function public.pf_push_claim() returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb;
begin
 delete from pagifarm_push.sent where at<now()-interval '1 day';
 with d as materialized(select * from pagifarm_push.due()),
 mine as(insert into pagifarm_push.sent(key) select d.key from d on conflict do nothing returning key),
 staff as(select u from public.pf_runtime_state s,lateral jsonb_array_elements(s.payload->'staff') u where s.id=1 and u->>'isActive'='true' and coalesce(u->>'mustChangePassword','false')<>'true'
  and not coalesce(u->'permissionOverrides'->'revoke' ? 'notifications.view',false))
 select coalesce(jsonb_agg(jsonb_build_object('endpoint',v.endpoint,'p256dh',v.p256dh,'auth',v.auth,'message',jsonb_build_object('title',left(d.n->>'title',120),'body',left(d.n->>'message',300),'link',d.n->>'linkPath','tag',d.n->>'id'))),'[]'::jsonb) into r
 from d join mine using(key) join staff on case when coalesce(d.n->>'targetUserId','')<>'' then staff.u->>'id'=d.n->>'targetUserId'
   else coalesce(d.n->>'privateToUser','false')<>'true' and coalesce(nullif(d.n->>'targetRole',''),'ALL') in('ALL',staff.u->>'role') and staff.u->>'id' is distinct from d.n->>'senderId' end
 join pagifarm_push.device v on v.user_id=staff.u->>'id';
 return r;
end $$;
revoke all on all functions in schema pagifarm_push from public, anon, authenticated, service_role;
revoke all on function public.pf_push_keys(text,jsonb),public.pf_push_save(text,text,text,text,text),public.pf_push_remove(text,text[]),public.pf_push_mine(text,text),public.pf_push_claim() from public, anon, authenticated;
grant execute on function public.pf_push_keys(text,jsonb),public.pf_push_save(text,text,text,text,text),public.pf_push_remove(text,text[]),public.pf_push_mine(text,text),public.pf_push_claim() to service_role;
commit;

-- == JADWAL ==
create extension if not exists pg_cron;
create extension if not exists pg_net;
-- Edge Function hanya dipanggil bila memang ada yang harus dikirim.
create function pagifarm_push.tick() returns void language plpgsql set search_path='' as $$
declare u text;
begin
 select function_url into u from pagifarm_push.config where id=1;
 if u is null or not exists(select 1 from pagifarm_push.device) or not exists(select 1 from pagifarm_push.due()) then return; end if;
 perform net.http_post(url:=u,body:='{"action":"send"}'::jsonb,headers:='{"Content-Type":"application/json"}'::jsonb,timeout_milliseconds:=20000);
end $$;
revoke all on function pagifarm_push.tick() from public, anon, authenticated, service_role;
update pagifarm_push.config set function_url='__URL__/functions/v1/pagifarm-push';
select cron.schedule('pagifarm-notifikasi-hp','* * * * *','select pagifarm_push.tick()');
select cron.schedule('pagifarm-notifikasi-hp-riwayat','30 19 * * *',$$delete from cron.job_run_details where end_time<now()-interval '3 days' and jobid in(select jobid from cron.job where jobname='pagifarm-notifikasi-hp')$$);
-- Batal: select cron.unschedule('pagifarm-notifikasi-hp'); select cron.unschedule('pagifarm-notifikasi-hp-riwayat');
-- drop function public.pf_push_keys,public.pf_push_save,public.pf_push_remove,public.pf_push_mine,public.pf_push_claim; drop schema pagifarm_push cascade;
