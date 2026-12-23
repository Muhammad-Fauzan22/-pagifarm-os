"""Follow-on to successful staging-commerce-smoke.py. Only marked synthetic purchase."""
import importlib.util,pathlib,datetime,uuid
spec=importlib.util.spec_from_file_location('cms',pathlib.Path(__file__).with_name('staging-cms-smoke.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
owner=m.login('qa-owner@pagifarm.example',m.cfg['password'])
s=m.api('snapshot',token=owner);version=s['version'];data=s['data']
assert len(data['purchases'])==1 and len(data['suppliers'])==1
p=data['purchases'][0];supplier=data['suppliers'][0]
assert supplier['name'].startswith('QA STAGING ONLY ') and p['notes']==supplier['name'] and p['supplierId']==supplier['id']
assert p['totalIdr']==20000 and p['paidAmountIdr']==0 and p['inventoryReceived'] and not p['paymentEntries']
account=next(a for a in data['financialAccounts'] if a['isActive'])
today=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).date().isoformat()
cash_start=len(data['cashTransactions'])
def run(name,v):
    global version,data
    r=m.api(name,[v],owner,version);version=r['version'];data=r['data'];return r['result']
advance={'requestId':str(uuid.uuid4()),'purchaseId':p['id'],'paymentDate':today,'amountIdr':5000,'source':'PERSONAL_MONEY','cashAccountId':None,'paidByStaffId':s['user']['id'],'method':'TUNAI','notes':'QA STAGING ONLY'}
run('payPurchaseV2Tx',advance);p1=run('payPurchaseV2Tx',advance)
assert p1['paidAmountIdr']==5000 and len(data['cashTransactions'])==cash_start
farm={**advance,'requestId':str(uuid.uuid4()),'amountIdr':15000,'source':'FARM_CASH','cashAccountId':account['id'],'paidByStaffId':None}
run('payPurchaseV2Tx',farm);p2=run('payPurchaseV2Tx',farm)
assert p2['paidAmountIdr']==20000 and p2['paymentStatus']=='LUNAS' and len(data['cashTransactions'])==cash_start+1
reimburse={'requestId':str(uuid.uuid4()),'purchaseId':p['id'],'purchasePaymentId':advance['requestId'],'reimburseDate':today,'cashAccountId':account['id'],'method':'TUNAI'}
run('reimbursePurchaseV2Tx',reimburse);p3=run('reimbursePurchaseV2Tx',reimburse)
assert p3['paidAmountIdr']==20000 and len(data['cashTransactions'])==cash_start+2
assert sum(x['amountIdr'] for x in data['cashTransactions'] if x.get('purchaseId')==p['id'])==20000
print('PASS real supplier partial advance/farm payment and reimbursement retries; exactly Rp20000 expense, no double count',flush=True)
