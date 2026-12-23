// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { validateReleaseConfig } from '@/lib/releaseConfig';
import { MAX_REQUEST_BYTES, projectStaff, projectSharedSettings, readCommandEnvelope } from '@/domain/cloudBoundary';
import { buildExcelReport, reportCell, reportSheets } from '@/services/reporting/exportExcel';

const configured = {
  VITE_DATA_MODE: 'supabase', VITE_SUPABASE_URL: 'https://test-project.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_synthetic_example',
};

describe('Build guard', () => {
  it('allows local demo, rejects missing or demo mode in hosted build', () => {
    expect(() => validateReleaseConfig({}, false)).not.toThrow();
    expect(() => validateReleaseConfig({}, true)).toThrow('supabase');
    expect(() => validateReleaseConfig({ VITE_DATA_MODE: 'demo', VITE_APP_ENV: 'production' }, false)).toThrow('supabase');
    expect(() => validateReleaseConfig({ VITE_DATA_MODE: 'Supabase' }, false)).toThrow('huruf kecil');
  });
  it('requires a valid public configuration for release', () => {
    expect(() => validateReleaseConfig(configured, true)).not.toThrow();
    expect(() => validateReleaseConfig({...configured,VITE_APP_ENV:'production'}, true)).toThrow('PagiFarm OS');
    expect(() => validateReleaseConfig({...configured,VITE_APP_ENV:'production',VITE_SUPABASE_URL:'https://fecttvtxbvdzgwmdwrbk.supabase.co'}, true)).not.toThrow();
    expect(() => validateReleaseConfig({ VITE_DATA_MODE: 'supabase' }, true)).toThrow('wajib');
    expect(() => validateReleaseConfig({ ...configured, VITE_SUPABASE_URL: 'http://test-project.supabase.co' }, true)).toThrow('HTTPS');
    expect(() => validateReleaseConfig({ ...configured, VITE_SUPABASE_URL: 'https://username:password@test-project.supabase.co' }, true)).toThrow('origin');
  });
  it('accepts anon JWT and refuses service role or server secrets without echoing values', () => {
    const jwt = (role: string) => 'header.' + Buffer.from(JSON.stringify({ role })).toString('base64url') + '.signature';
    expect(() => validateReleaseConfig({ ...configured, VITE_SUPABASE_PUBLISHABLE_KEY: jwt('anon') }, true)).not.toThrow();
    expect(() => validateReleaseConfig({ ...configured, VITE_SUPABASE_PUBLISHABLE_KEY: jwt('service_role') }, true)).toThrow('bukan kredensial server');
    expect(() => validateReleaseConfig({ ...configured, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_fake_do_not_echo' }, true)).toThrow('bukan kredensial server');
    expect(() => validateReleaseConfig({ ...configured, VITE_SERVICE_ROLE_KEY: 'synthetic-secret' }, true)).toThrow('VITE_SERVICE_ROLE_KEY');
  });
});

describe('Cloud boundary', () => {
  const request = (body: string) => new Request('http://localhost/api', { method: 'POST', body });
  it('whitelists settings and staff fields including required role data', () => {
    expect(projectStaff({ id:'1', role:'OWNER', email:'local@example.invalid', passwordHash:'no', futureToken:'no' })).toEqual({ id:'1', role:'OWNER', email:'local@example.invalid' });
    expect(projectStaff({ id:'1', role:'OWNER', email:'local@example.invalid', mustChangePassword:true },false)).toEqual({ id:'1',role:'OWNER' });
    expect(projectSharedSettings({ id:'s', farmName:'PagiFarm', defaultLossPct:0, financeSalary:[1], privateToken:'no' })).toEqual({ id:'s',farmName:'PagiFarm',defaultLossPct:0 });
  });
  it('rejects oversized UTF-8 even without content-length', async () => {
    const raw = JSON.stringify({command:'test',args:['🥬'.repeat(MAX_REQUEST_BYTES/4)]});
    expect(raw.length).toBeLessThan(MAX_REQUEST_BYTES);
    await expect(readCommandEnvelope(request(raw))).rejects.toMatchObject({status:413});
  });
  it('accepts a bounded envelope and rejects malformed or invalid envelopes', async () => {
    const body = {command:'snapshot',args:[],version:1};
    expect(await readCommandEnvelope(request(JSON.stringify(body)))).toEqual(body);
    for(const raw of ['{','null','[]','{"command":"snapshot"}','{"command":"snapshot","args":{}}']) {
      await expect(readCommandEnvelope(request(raw))).rejects.toMatchObject({status:400});
    }
  });
});

describe('Excel writer', () => {
  const options = {
    filename:'synthetic.xlsx', title:'QA lokal', subtitle:'Periode', sheetName:'Monitoring',
    columns:[{header:'pH',key:'ph',numFmt:'0.00'},{header:'Catatan',key:'note'},{header:'PPM',key:'ppm'}],
    rows:[{ph:0,note:'=1+2',ppm:null},{ph:6.2,note:'Kale & pakcoy',ppm:780}],
    summaryPairs:[['Jumlah',2]] as Array<[string,number]>,
  };
  it('keeps null blank, zero numeric, all text literal; rejects formula objects and NaN', () => {
    expect(reportCell(null)).toBeNull();
    expect(reportCell(0,'0.00')).toEqual({value:0,type:Number,format:'0.00'});
    expect(reportCell('=1+2')).toEqual({value:'=1+2',type:String});
    expect(()=>reportCell({formula:'1+2'})).toThrow();
    expect(()=>reportCell(NaN)).toThrow();
  });
  it('keeps sheet layout, frozen header and filter, generates a real zip-format workbook', async () => {
    expect(reportSheets(options)).toMatchObject([{sheet:'Ringkasan',stickyRowsCount:1},{sheet:'Monitoring',stickyRowsCount:1,autoFilter:{from:{row:1,column:1},to:{row:3,column:3}}}]);
    const blob = await buildExcelReport(options);
    expect(blob.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect([...new Uint8Array(await blob.arrayBuffer()).slice(0,4)]).toEqual([80,75,3,4]);
  });
});
