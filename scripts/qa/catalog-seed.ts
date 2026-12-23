import {parseCmsMutation,cmsStringKeys} from '../../src/domain/websiteCms';
import source from '../../src/data/catalog/ownerCatalogDraft.json';
import {DEFAULT_SITE_STRINGS} from '../../../pagifarm-living-experience/src/data/siteStrings';
const input=[...source.products.map(x=>parseCmsMutation('catalog_products',x.id,x.data)),...source.programs.map(x=>parseCmsMutation('catalog_programs',x.id,x.data)),...Object.entries(DEFAULT_SITE_STRINGS).filter(([id])=>cmsStringKeys.includes(id)&&id!=='programs.history.heading').map(([id,value])=>parseCmsMutation('site_strings',id,{value}))];
if(input.some(x=>x.group!=='site_strings'&&(x.data as {status:string}).status!=='draft'))throw Error('Hanya draf');
console.log(`do $seed$
declare r jsonb; n integer:=0;
begin
if (select revision from public.pf_cms_revision where id=1 for update) is distinct from 0 or exists(select from public.pf_website_publication) then raise exception 'CMS sudah digunakan'; end if;
for r in select * from jsonb_array_elements('${JSON.stringify(input).replaceAll("'","''")}'::jsonb) loop
if r->>'group' not in ('catalog_products','catalog_programs','site_strings') then raise exception 'Grup salah';end if;
execute format('insert into public.%I (id,data) values ($1,$2)','pf_cms_'||(r->>'group')) using r->>'id',r->'data';
n:=n+1;
insert into public.pf_cms_audit(actor_id,action,group_key,record_id,revision) values('system:owner-source','save_draft',r->>'group',r->>'id',n);
end loop;
update public.pf_cms_revision set revision=n,updated_by='system:owner-source',updated_at=now() where id=1;
end $seed$;`);
