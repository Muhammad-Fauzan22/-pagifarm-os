import {serveImage,mediaBase} from '../../server/cmsMedia.mjs';
import assert from 'node:assert/strict';
const name=crypto.randomUUID()+'.jpg',base='https://example.invalid',product={image:mediaBase(base)+name};
let payload={},reads=0;
const query={select:()=>query,eq:()=>query,maybeSingle:async()=>({data:{payload}})};
const admin={from:()=>query,storage:{from:()=>({download:async()=>{reads++;return {data:new Blob(['test'])}}})}};
for(const [rows,status] of [[[],404],[[product],200],[[],404]]){
 payload={catalog_products:rows};const r=await serveImage(admin,base,name);
 assert.equal(r.status,status);assert.equal(r.headers.get('Cache-Control'),'no-store');
}
assert.equal(reads,1);console.log('PASS draft blocked, published media delivered, hidden media blocked; mock storage');
