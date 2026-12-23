import {describe,it,expect} from 'vitest';
import {CURRENT_RELEASE,compareVersions,parseRelease,requiresUpdate,clientVersionAllowed} from '@/domain/appRelease';
import {beginCriticalWork,freezeCriticalWork,unfreezeCriticalWork,pendingCriticalWork,trackCriticalWork} from '@/features/updates/criticalWork';

describe('PWA release policy',()=>{
 const raw={version:'2.2.0',minimumVersion:'2.1.0',revision:'0123456789abcdef0123',notes:['Uji pembaruan']};
 it('uses numeric semver and refuses invalid metadata',()=>{
  expect(compareVersions('2.10.0','2.9.9')).toBe(1);
  expect(compareVersions('2.1.0','2.1.0')).toBe(0);
  expect(()=>compareVersions('v2.0.1','2.0.1')).toThrow();
  expect(parseRelease(raw)).toEqual(raw);
  for(const bad of [{...raw,minimumVersion:'3.0.0'},{...raw,revision:'../malicious'},{...raw,notes:[null]},{...raw,notes:['x'.repeat(241)]}])expect(parseRelease(bad)).toBeNull();
  expect(parseRelease({ ...CURRENT_RELEASE,revision:raw.revision})).not.toBeNull();
 });
 it('makes only below-minimum releases mandatory',()=>{
  expect(requiresUpdate('2.0.1',raw)).toBe(true);
  expect(requiresUpdate('2.1.0',raw)).toBe(false);
  expect(requiresUpdate('2.2.0',raw)).toBe(false);
 });
 it('allows reads from old clients, denies mutation before execution only if minimum is configured',()=>{
  expect(clientVersionAllowed('snapshot',undefined,'2.1.0')).toBe(true);
  expect(clientVersionAllowed('receivePurchasePartialTx',undefined,'2.1.0')).toBe(false);
  expect(clientVersionAllowed('cmsPublish','2.0.1','2.1.0')).toBe(false);
  expect(clientVersionAllowed('createCashV2Tx','2.1.0','2.1.0')).toBe(true);
  expect(clientVersionAllowed('createCashV2Tx',undefined,undefined)).toBe(true);
  expect(()=>clientVersionAllowed('snapshot','2.1.0','invalid')).toThrow();
 });
 it('prevents activation during queued or pending work; locks and releases safely',async()=>{
  const end=beginCriticalWork();
  expect(pendingCriticalWork()).toBe(1);expect(freezeCriticalWork()).toBe(false);
  end();end();expect(pendingCriticalWork()).toBe(0);
  await expect(trackCriticalWork(async()=>{throw Error('failure');})).rejects.toThrow('failure');
  expect(pendingCriticalWork()).toBe(0);
  expect(freezeCriticalWork()).toBe(true);
  await expect(trackCriticalWork(async()=>undefined)).rejects.toThrow('Pembaruan');
  unfreezeCriticalWork();
  await expect(trackCriticalWork(async()=>42)).resolves.toBe(42);
  expect(pendingCriticalWork()).toBe(0);
 });
});
