"""Uses QA-only staging credentials created by staging-cms-smoke.py. Never production."""
import importlib.util, pathlib, datetime, uuid
spec=importlib.util.spec_from_file_location('cms',pathlib.Path(__file__).with_name('staging-cms-smoke.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
owner=m.login('qa-owner@pagifarm.example',m.cfg['password']); manager=m.login('qa-manager@pagifarm.example',m.cfg['manager_password'])
s=m.api('snapshot',token=owner); version=s['version']; data=s['data']
assert not data['monitoringLogs'] and not data['incidents'] and not data['cashTransactions']
area=next(a for a in data['areas'] if a['verificationStatus']!='provisional' and not a['isArchived'])
account=data['financialAccounts'][0]
def command(name,arg,expected=200):
    global version
    r=m.api(name,arg,owner,version,expected)
    if expected==200: version=r['version']
    return r
today=datetime.date.today().isoformat()
v={'inspectionDate':today,'shift':'PAGI','areaId':area['id'],'phBefore':6.2,'ppmBefore':780,'nutrientAddedMl':12,'phUpAddedMl':0,'phDownAddedMl':None,'phAfter':6.4,'ppmAfter':920,'notes':'QA STAGING ONLY','pumpCondition':'TIDAK_TERCATAT','waterCirculation':'TIDAK_TERCATAT','gullyCleanliness':'TIDAK_TERCATAT','areaCleanliness':'TIDAK_TERCATAT','plantCondition':'TIDAK_TERCATAT'}
r=command('createMonitoringLogV2Tx',[v]); row=r['data']['monitoringLogs'][0]
for k in ['phBefore','ppmBefore','nutrientAddedMl','phUpAddedMl','phDownAddedMl','phAfter','ppmAfter']: assert row[k]==v[k], (k,row.get(k))
v={'areaId':area['id'],'category':'OPERASIONAL','title':'QA STAGING ONLY','description':'QA unknown affected population','riskLevel':'SEDANG','affectedPlants':None,'responsibleId':s['user']['id'],'deadlineDate':''}
r=command('createIncident',[v]); assert r['data']['incidents'][0]['affectedPlants'] is None
print('PASS real Edge monitoring before/after and optional null vs zero; incident unknown count remains null',flush=True)
cash={'requestId':str(uuid.uuid4()),'transactionDate':today,'type':'PEMASUKAN','category':'QA STAGING ONLY','description':'QA test, not business transaction','amountIdr':1000,'accountId':account['id'],'destinationAccountId':None,'paymentMethod':'TUNAI'}
r=command('createCashV2Tx',[cash]); cid=r['result']['id']
r=command('createCashV2Tx',[cash]); assert len(r['data']['cashTransactions'])==1
r=command('reverseCashTransactionTx',[cid,'QA reversal'])
assert len(r['data']['cashTransactions'])==2
assert next(x for x in r['data']['cashTransactions'] if x['id']==cid)['approvalStatus']=='DISETUJUI'
r=command('reverseCashTransactionTx',[cid,'QA reversal']); assert len(r['data']['cashTransactions'])==2
print('PASS real Edge cash idempotency and append-only reversal',flush=True)
d=m.read(owner); rev=d['revision']; rev=m.mutate(owner,rev,'site_strings','about.heading',{'value':'QA STAGING ONLY'})['result']['revision']
m.api('cmsPublish',[rev],owner)
assert m.public()[0]['payload']['strings']['about.heading']=='QA STAGING ONLY'
history=m.api('cmsHistory',token=owner)['result']
assert any(e['action']=='publish' and e['revision']==rev for e in history['events'])
assert any(p['revision']==rev for p in history['publications'])
m.api('cmsHistory',token=manager,expected=403)
rev=m.mutate(owner,rev,'site_strings','about.heading',None)['result']['revision']
m.api('cmsPublish',[rev],owner)
assert m.public()[0]['payload']['strings']=={}
print('PASS new dynamic text key through real Edge, protected audit history, empty snapshot restored',flush=True)
print('QA staging internal records are explicitly synthetic, not production imports; preserve for audit until reset.',flush=True)
