const valid=/^[a-f0-9-]{36}\.(jpg|png|webp)$/;
const root=url=>url.replace(/\/$/,'')+'/functions/v1/';
export const mediaBase=url=>root(url)+'pagifarm-website?media=';
/** Foto yang diunggah sebelum Desember 2026 beralamat di pagifarm-api. Berkasnya sama. */
const bases=url=>[mediaBase(url),root(url)+'pagifarm-api?media='];
/** Semua alamat foto unggahan di dalam sebuah isi, di kedalaman mana pun. */
export function mediaNames(value,url,found=new Set()){
 if(typeof value==='string'){for(const b of bases(url))if(value.startsWith(b)&&valid.test(value.slice(b.length)))found.add(value.slice(b.length));}
 else if(value&&typeof value==='object')for(const v of Object.values(value))mediaNames(v,url,found);
 return found;
}
export async function serveImage(admin,url,name){
 const denied=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
 if(!valid.test(name||''))return denied();
 // Hanya foto yang dipakai versi terbit yang boleh dibuka umum.
 const {data,error}=await admin.from('pf_website_publication').select('payload').eq('id',1).maybeSingle();
 if(error||!mediaNames(data?.payload,url).has(name))return denied();
 const file=await admin.storage.from('pf-website-media').download('public-images/'+name);
 if(file.error||!file.data)return denied();
 return new Response(file.data,{headers:{'Content-Type':name.endsWith('.jpg')?'image/jpeg':name.endsWith('.png')?'image/png':'image/webp','Cache-Control':'public, max-age=604800','Access-Control-Allow-Origin':'*','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}});
}
/** Alamat sementara (1 jam) supaya foto draf bisa dilihat di Website Manager. */
export async function previews(admin,url,data){
 const names=[...mediaNames(data?.groups,url)];if(!names.length)return;
 const r=await admin.storage.from('pf-website-media').createSignedUrls(names.map(n=>'public-images/'+n),3600);
 if(r.data)data.previews=Object.fromEntries(r.data.filter(x=>x.signedUrl&&x.path).flatMap(x=>bases(url).map(b=>[b+x.path.split('/').pop(),x.signedUrl])));
}
