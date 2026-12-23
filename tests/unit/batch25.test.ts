import {it,expect} from 'vitest';
import {emptySettings,cmsSchemas} from '../../src/domain/websiteCms';
const parse=(patch:object)=>cmsSchemas.site_settings.safeParse({...emptySettings,...patch}).success;
it('accepts existing settings and blocks external navigation',()=>{
 expect(parse({})).toBe(true);
 const menu=(path:string)=>parse({navigation:[{path:'/program',label:'Belajar',children:[{label:'Program',path}]}]});
 expect(menu('/program/workshop')).toBe(true);
 expect(menu('//other.example')).toBe(false);
 expect(menu('javascript:void(0)')).toBe(false);
});
it('requires media rights and alt text for gallery blocks',()=>{
 const image={page:'farm',kind:'gallery',title:'A',body:'B',photo:'/images/test.jpg',alt:'C',rights:false};
 expect(parse({blocks:[image]})).toBe(false);
 expect(parse({blocks:[{...image,rights:true}]})).toBe(true);
 expect(parse({blocks:[{...image,rights:true,alt:''}]})).toBe(false);
});
