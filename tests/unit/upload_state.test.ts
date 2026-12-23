import {test,expect} from 'vitest';
import {startMediaUpload} from '@/features/website/uploadState';
test('upload lock is exclusive and a late release cannot unlock another transfer',()=>{
 const finish=startMediaUpload();
 expect(()=>startMediaUpload()).toThrow();
 finish();const next=startMediaUpload();finish();
 expect(()=>startMediaUpload()).toThrow();
 next();startMediaUpload()();
});
