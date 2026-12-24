import {it,expect} from 'vitest';
import {cmsRpcError} from '@/domain/catalogMapping';
it('kesalahan database dijelaskan tanpa membuka rincian lain',()=>{
 expect(cmsRpcError({code:'P0001',message:'Versi tidak ditemukan'}).status).toBe(400);
 expect(cmsRpcError({code:'40001'}).status).toBe(409);
 expect(cmsRpcError({code:'42501'}).status).toBe(403);
 expect(cmsRpcError({code:'23514'}).status).toBe(400);
 expect(cmsRpcError({code:'P0001',message:'private database detail'})).toEqual({status:503,message:'Penyimpanan website gagal. Coba lagi sebentar.'});
});
