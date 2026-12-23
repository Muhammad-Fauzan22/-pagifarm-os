"""One-time real staging commerce smoke. Adds only marked QA synthetic records.
Requires external stage QA config; refuses nonempty commerce state. No production.
Preserve append-only test ledger for audit; reset staging through approved process.
"""
import importlib.util, pathlib, datetime, uuid, os
spec=importlib.util.spec_from_file_location('cms',pathlib.Path(__file__).with_name('staging-cms-smoke.py')); m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
owner=m.login('qa-owner@pagifarm.example',m.cfg['password'])
s=m.api('snapshot',token=owner); version=s['version']; data=s['data']
assert s['user']['role']=='OWNER'
assert all(not data[k] for k in ['suppliers','salesOrders','purchases','invoices','payments','inventoryMovements']), 'Stage commerce not empty; inspect existing data rather than repeat'
resume=os.environ.get('PF_STAGE_RESUME_CUSTOMER')=='1'
if resume:
    assert len(data['customers'])==1 and data['customers'][0]['name'].startswith('QA STAGING ONLY ') and data['customers'][0]['notes']=='Synthetic QA not customer data'
    tag=data['customers'][0]['name']
else:
    assert not data['customers']
    tag='QA STAGING ONLY '+uuid.uuid4().hex[:8]
today=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).date().isoformat()
def run(name,v):
    global version,data
    r=m.api(name,v,owner,version); version=r['version']; data=r['data']; return r.get('result')
def find(group,id): return next(x for x in data[group] if x['id']==id)
def match(group,key,value): return next(x for x in data[group] if x.get(key)==value)
def uid(): return str(uuid.uuid4())
if not resume: run('createCustomer',[{'name':tag,'category':'LAINNYA','paymentTermsDays':7,'notes':'Synthetic QA not customer data'}])
customer=match('customers','name',tag)
run('createSupplier',[{'name':tag}]); supplier=match('suppliers','name',tag)
run('createInventoryItem',[{'sku':tag.replace(' ','-'),'name':tag,'category':'HASIL_PANEN','unit':'kg','minStock':0,'storageLocation':'QA ONLY'}]); item=match('inventoryItems','name',tag)
crop=next(x for x in data['crops'] if x['isActive']); account=next(x for x in data['financialAccounts'] if x['isActive'])
stock=lambda: find('inventoryItems',item['id'])['currentStock']
cash_count=len(data['cashTransactions'])
purchase={'requestId':uid(),'supplierId':supplier['id'],'purchaseDate':today,'receivedDate':None,'items':[{'inventoryItemId':item['id'],'quantityMilli':2000,'unitPriceIdr':10000}],'discountIdr':0,'additionalCostIdr':0,'notes':tag}
p=run('createPurchaseV2Tx',[purchase]); assert p['totalIdr']==20000 and stock()==0 and not p['inventoryReceived']
run('createPurchaseV2Tx',[purchase]); assert len(data['purchases'])==1
receipt={'purchaseId':p['id'],'receivedDate':today}
run('receivePurchaseV2Tx',[receipt]); run('receivePurchaseV2Tx',[receipt])
assert stock()==2 and len(data['inventoryMovements'])==1 and len(data['cashTransactions'])==cash_count
print('PASS real purchase order idempotent; receipt adds 2 kg once, no cash fabricated',flush=True)
sale={'requestId':uid(),'customerId':customer['id'],'orderDate':today,'deliveryDate':today,'items':[{'cropVarietyId':crop['id'],'inventoryItemId':item['id'],'quantityGrams':750,'packCount':3,'packWeightGrams':250,'unitPriceIdr':16500},{'cropVarietyId':crop['id'],'inventoryItemId':item['id'],'quantityGrams':250,'packCount':None,'packWeightGrams':None,'unitPriceIdr':10000}],'discountIdr':500,'deliveryFeeIdr':2000,'notes':tag}
r=run('createSalesV2Tx',[sale]); order=r['order']; invoice=r['invoice']
assert order['totalIdr']==53500 and stock()==2 and invoice['originalAmountIdr']==53500
assert run('createSalesV2Tx',[sale])['invoice']['id']==invoice['id']; assert len(data['invoices'])==1
dispatch={'salesOrderId':order['id'],'deliveryDate':today,'stockTargets':[item['id'],item['id']]}
run('dispatchSalesV2Tx',[dispatch]); run('dispatchSalesV2Tx',[dispatch]); assert stock()==1 and len(data['inventoryMovements'])==2 and len(data['cashTransactions'])==cash_count
print('PASS real pack/kg sale 1 kg, one invoice Rp53500; dispatch subtracts 1 kg once, no cash fabricated',flush=True)
pay={'invoiceId':invoice['id'],'paymentDate':today,'amountIdr':10000,'method':'TUNAI','cashAccountId':account['id'],'idempotencyKey':uid(),'notes':tag}
q=run('recordCustomerPaymentTx',[pay]); run('recordCustomerPaymentTx',[pay])
assert find('invoices',invoice['id'])['paidAmountIdr']==10000 and len(data['cashTransactions'])==cash_count+1
run('reverseCustomerPaymentTx',[q['id'],'QA correction']); run('reverseCustomerPaymentTx',[q['id'],'QA correction'])
assert find('invoices',invoice['id'])['paidAmountIdr']==0 and len(data['cashTransactions'])==cash_count+2
print('PASS real partial customer payment idempotent; reversal restores receivable and preserves ledger',flush=True)
print('QA synthetic records retained for audit; no historical workbooks imported. Reset only staging before UAT.',flush=True)
