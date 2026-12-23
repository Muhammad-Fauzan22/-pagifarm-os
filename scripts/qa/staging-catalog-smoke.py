"""Real isolated staging only. Synthetic catalog test; clear draft/public fixture in finally."""
import importlib.util,pathlib,datetime,json,sys
spec=importlib.util.spec_from_file_location('cms',pathlib.Path(__file__).with_name('staging-cms-smoke.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
owner=m.login('qa-owner@pagifarm.example',m.cfg['password'])
d=m.read(owner)
assert all(not v for v in d['groups'].values()), 'CMS draft must be empty before exercise'
assert not any(m.public()[0]['payload'][k] for k in ('catalog_products','catalog_programs','strings','posts'))
item=next(i for i in d['catalog_inventory'] if i['name'].startswith('QA STAGING ONLY ') and i['unit']=='kg')
rev=d['revision']; slug='qa-staging-mapping'; group='catalog_products'
today=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).date()
product={'name':'QA STAGING ONLY - mapping','description':'Synthetic QA; not a real product','image':'/images/test.webp','category':'sayuran-segar','unit_label':'250 g','weight_grams':250,'status':'ready','rights_confirmed':True,'price_confirmed':True,'price_idr':16500,'reference_price_idr':20000,'price_valid_until':str(today+datetime.timedelta(days=1)),'inventory_item_id':item['id'],'review_note':'QA PRIVATE INTERNAL'}
try:
    m.mutate(owner,rev,group,slug,{**product,'inventory_item_id':'missing-id'},expected=400)
    rev=m.mutate(owner,rev,group,slug,product)['result']['revision']
    assert not m.public()[0]['payload']['catalog_products']
    m.api('cmsPublish',[rev],owner)
    row=m.public()[0]; p=row['payload']['catalog_products'][0]
    assert row['revision']==rev and (p['weight_grams'],p['unit_label'],p['price_idr'],p['reference_price_idr'])==(250,'250 g',16500,20000)
    assert not {'inventory_item_id','review_note','currentStock','stock','status','rights_confirmed'}.intersection(p)
    print('PASS exact mapped QA pack, confirmed price and reference price; no internal stock/ID leaked; invalid mapping denied',flush=True)
    if len(sys.argv)>2: pathlib.Path(sys.argv[2]).write_text(json.dumps([row]))
    rev=m.mutate(owner,rev,group,slug,{**product,'price_confirmed':False})['result']['revision']
    m.api('cmsPublish',[rev],owner); p=m.public()[0]['payload']['catalog_products'][0]
    assert p['price_idr'] is None and p['reference_price_idr'] is None
    print('PASS unconfirmed prices stripped on republish',flush=True)
finally:
    d=m.read(owner)
    if any(x['id']==slug for x in d['groups'][group]):
        rev=m.mutate(owner,d['revision'],group,slug,None)['result']['revision']
        m.api('cmsPublish',[rev],owner)
    assert not m.public()[0]['payload']['catalog_products']
    print('PASS QA mapping fixture removed from public snapshot',flush=True)
