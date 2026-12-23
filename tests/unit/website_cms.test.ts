import {describe,it,expect} from 'vitest';
import {parseCmsMutation,validVideoSource,cmsSchemas} from '@/domain/websiteCms';
import catalog from '@/data/catalog/ownerCatalogDraft.json';
import {hasPermission} from '@/domain/policies';
describe('website CMS contract',()=>{
  it('recognizes only supported platform video URLs and secure MP4 URLs',()=>{
    expect(validVideoSource('instagram','https://www.instagram.com/pagifarm/reel/DeLRBflTPK6/')).toBe(true);
    expect(validVideoSource('instagram','https://instagram.com/pagifarm')).toBe(false);
    expect(validVideoSource('tiktok','https://www.tiktok.com/@abc/video/12345')).toBe(true);
    expect(validVideoSource('local','/videos/test.mp4')).toBe(true);
    expect(validVideoSource('local','javascript:foo.mp4')).toBe(false);
    expect(validVideoSource('local','/videos/../private.mp4')).toBe(false);
  });
  it('validates all source catalog offers without approving price, rights or stock',()=>{
    expect(catalog.products).toHaveLength(9);expect(catalog.programs).toHaveLength(3);
    expect(new Set(catalog.products.map(v=>v.id)).size).toBe(9);
    for(const p of catalog.products){expect(cmsSchemas.catalog_products.parse(p.data).status).toBe('draft');expect(p.data.price_confirmed).toBe(false);expect(p.data.inventory_item_id).toBe('');}
    for(const p of catalog.programs){expect(cmsSchemas.catalog_programs.parse(p.data).status).toBe('draft');expect(p.data.price_confirmed).toBe(false);}
    expect(()=>parseCmsMutation('catalog_products',catalog.products[0].id,{...catalog.products[0].data,status:'ready'})).toThrow();
    expect(()=>parseCmsMutation('catalog_products',catalog.products[0].id,{...catalog.products[0].data,price_confirmed:true})).toThrow();
  });
  it('rejects unknown fields, unsafe links, unmapped text keys and incorrect placement IDs',()=>{
    expect(()=>parseCmsMutation('site_strings','unknown',{value:'abc'})).toThrow();
    expect(()=>parseCmsMutation('site_strings','home.hero.title',{value:'test',private:'secret'})).toThrow();
    expect(()=>parseCmsMutation('content_placements','wrong',{content_id:'p',page_key:'homepage',section_key:'video-gallery',sort_order:0,is_active:true})).toThrow();
  });
  it('allows Owner and explicitly delegated editor, not ordinary Marketing',()=>{
    expect(hasPermission('OWNER','cms.manage')).toBe(true);expect(hasPermission('MARKETING','cms.manage')).toBe(false);expect(hasPermission('MARKETING','cms.manage',false,{grant:['cms.manage']})).toBe(true);
  });
});
