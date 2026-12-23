const valid=/^[a-f0-9-]{36}\.(jpg|png|webp)$/;
export const mediaBase=url=>url.replace(/\/$/,'')+'/functions/v1/pagifarm-api?media=';
const fields=data=>[data?.heroImageUrl,data?.image,data?.thumbnail_url,...(data?.blocks||[]).map(b=>b.photo)].filter(v=>typeof v==='string');
export function isPublishedImage(payload,url){
 return [payload?.settings,...(payload?.catalog_products||[]),...(payload?.catalog_programs||[]),...(payload?.posts||[])].some(row=>fields(row).includes(url));
}
export async function serveImage(admin,base,name){
 const denied=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
 if(!valid.test(name||''))return denied();
 const {data,error}=await admin.from('pf_website_publication').select('payload').eq('id',1).maybeSingle();
 if(error||!isPublishedImage(data?.payload,mediaBase(base)+name))return denied();
 const result=await admin.storage.from('pf-website-media').download('public-images/'+name);
 if(result.error||!result.data)return denied();
 return new Response(result.data,{headers:{'Content-Type':name.endsWith('.jpg')?'image/jpeg':name.endsWith('.png')?'image/png':'image/webp','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}});
}
export async function previews(admin,base,data){
 if(!data?.groups)return;
 const prefix=mediaBase(base);
 const urls=[...new Set(Object.values(data.groups).flatMap(rows=>rows.flatMap(r=>fields(r.data))).filter(u=>u.startsWith(prefix)&&valid.test(u.slice(prefix.length))))];
 if(!urls.length)return;
 const result=await admin.storage.from('pf-website-media').createSignedUrls(urls.map(u=>'public-images/'+u.slice(prefix.length)),900);
 if(result.data)data.previews=Object.fromEntries(result.data.filter(r=>r.signedUrl&&r.path).map(r=>[prefix+r.path.split('/').pop(),r.signedUrl]));
}
