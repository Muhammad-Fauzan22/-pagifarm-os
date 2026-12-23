import {describe,it,expect} from 'vitest';
import {catalogMappingError,cmsRpcError} from '@/domain/catalogMapping';
describe('CMS catalog mapping and error boundary',()=>{
 const product={status:'ready',category:'sayuran-segar',inventory_item_id:'a'} as const;
 const stock={id:'a',category:'HASIL_PANEN',unit:'kg',isActive:true} as const;
 it('accepts verified active harvest stock in mass units only',()=>{
  expect(catalogMappingError(product,stock)).toBeNull();
  expect(catalogMappingError(product,{...stock,unit:'gram'})).toBeNull();
  expect(catalogMappingError(product,{...stock,unit:'pcs'})).toContain('gram atau kg');
  expect(catalogMappingError(product,{...stock,category:'BENIH'})).toContain('hasil panen');
  expect(catalogMappingError(product,{...stock,isActive:false})).toContain('tidak aktif');
  expect(catalogMappingError(product,undefined)).toContain('belum dipetakan');
  expect(catalogMappingError({...product,status:'draft'},undefined)).toBeNull();
 });
 it('classifies known invalid catalog mapping as 400 without leaking other SQL errors',()=>{
  expect(cmsRpcError({code:'P0001',message:'Item persediaan tidak aktif atau belum dipetakan'}).status).toBe(400);
  expect(cmsRpcError({code:'40001'}).status).toBe(409);
  expect(cmsRpcError({code:'42501'}).status).toBe(403);
  expect(cmsRpcError({code:'P0001',message:'private database detail'})).toEqual({status:503,message:'Website Manager belum tersedia atau penyimpanan gagal.'});
 });
});
