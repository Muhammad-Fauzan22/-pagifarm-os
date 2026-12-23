"""Real staging only: credential file external to repo, explicitly provisioned bootstrap.
No production use. QA fixture is removed by publishing an empty snapshot afterwards.
"""
import sys, json, urllib.request, urllib.error, datetime, base64
cfg=json.load(open(sys.argv[1]))
root=cfg['url'].rstrip('/')
assert root == 'https://zmojqmdkifpajdkwkvts.supabase.co', 'Expected isolated PagiFarm staging only'
key=cfg['key']
def http(path, method='GET', data=None, token=None, expected=200, headers=None, raw=False):
    h={'apikey':key,'Content-Type':'application/json'}
    if token: h['Authorization']='Bearer '+token
    if headers: h.update(headers)
    req=urllib.request.Request(root+path, data=data if isinstance(data,bytes) else json.dumps(data).encode() if data is not None else None,headers=h,method=method)
    try:
        with urllib.request.urlopen(req,timeout=35) as r: status=r.status; body=r.read()
    except urllib.error.HTTPError as e: status=e.code; body=e.read()
    if status not in ([expected] if isinstance(expected,int) else expected):
        # Server message only; never dump successful token responses.
        raise AssertionError(f'{method} {path.split("?")[0]} got {status}, expected {expected}; {body[:250] if status>=400 else ""}')
    if raw: return body
    return json.loads(body) if body else None
def api(command,args=None,token=None,version=None,expected=200):
    data={'command':command,'args':args or []}
    if version is not None: data['version']=version
    return http('/functions/v1/pagifarm-api','POST',data,token,expected)
def login(email,pw):
    return http('/auth/v1/token?grant_type=password','POST',{'email':email,'password':pw})['access_token']
def read(token): return api('cmsRead',token=token)['result']
def public(): return http('/rest/v1/pf_website_publication?id=eq.1&select=revision,published_at,payload')
def mutate(token,rev,group,id,data,expected=200): return api('cmsMutate',[group,id,data,rev],token,expected=expected)
if __name__=='__main__':
    owner='qa-owner@pagifarm.example'; manager='qa-manager@pagifarm.example'
    api('snapshot',expected=401)
    assert public()==[]
    api('bootstrap',[cfg['bootstrap'],[
     {'email':owner,'initialPassword':cfg['initial'],'username':'qa_owner','fullName':'QA only — owner','role':'OWNER'},
     {'email':manager,'initialPassword':cfg['manager_initial'],'username':'qa_manager','fullName':'QA only — manager','role':'MANAGER'}]])
    api('bootstrap',[cfg['bootstrap'],[]],expected=403)
    ot=login(owner,cfg['initial']); mt=login(manager,cfg['manager_initial'])
    api('cmsRead',token=ot,expected=403)
    for token,old,new in [(ot,cfg['initial'],cfg['password']),(mt,cfg['manager_initial'],cfg['manager_password'])]:
        ver=api('snapshot',token=token)['version']
        api('changePassword',[old,new],token,ver)
    ot=login(owner,cfg['password']); mt=login(manager,cfg['manager_password'])
    print('PASS Auth bootstrap one-time, password change gate, anonymous Edge access denied',flush=True)
    api('cmsRead',token=mt,expected=403)
    api('cmsPublish',[0],mt,expected=403)
    http('/rest/v1/pf_cms_content_posts?select=id','GET',expected=[401,403,404])
    http('/rest/v1/pf_runtime_state?select=id','GET',expected=[401,403,404])
    http('/rest/v1/rpc/pf_cms_read','POST',{'p_actor':'qa-owner'},expected=[401,403,404])
    print('PASS anonymous private tables and RPC denied; manager cannot access or publish CMS',flush=True)
    d=read(ot); assert d['revision']==0
    item=d['catalog_inventory'][0]
    post={'title':'QA STAGING ONLY','caption':'QA published caption','platform':'local','format':'vertical','source_url':'/videos/pagifarm-training-tour.mp4','thumbnail_url':'/images/test.webp','category':'Tour & Edukasi','duration_label':'','rights_confirmed':True,'status':'ready'}
    product={'name':'QA STAGING PRODUCT','description':'QA only; not business data','image':'/images/test.webp','category':'sayuran-segar','unit_label':'250 g','weight_grams':250,'status':'ready','rights_confirmed':True,'price_confirmed':False,'price_idr':123456,'reference_price_idr':234567,'price_valid_until':None,'inventory_item_id':item['id'],'review_note':'PRIVATE QA INTERNAL NOTE'}
    rev=0
    for group,id,data in [
     ('site_strings','home.hero.title',{'value':'QA STAGING ONLY'}),
     ('content_posts','qa-post',post),
     ('content_placements','qa-post:homepage',{'content_id':'qa-post','page_key':'homepage','section_key':'video-gallery','sort_order':1,'is_active':True}),
     ('content_posts','qa-draft',{**post,'status':'draft','caption':'QA PRIVATE DRAFT'}),
     ('catalog_products','qa-product',product)]:
        rev=mutate(ot,rev,group,id,data)['result']['revision']
    assert public()==[]
    mutate(ot,0,'site_strings','home.hero.title',{'value':'stale'},409)
    api('cmsPublish',[rev],ot)
    row=public()[0]; p=row['payload']
    assert row['revision']==rev and p['strings']['home.hero.title']=='QA STAGING ONLY'
    assert len(p['posts'])==1 and p['posts'][0]['caption']=='QA published caption'
    assert len(p['catalog_products'])==1 and p['catalog_products'][0]['price_idr'] is None and p['catalog_products'][0]['reference_price_idr'] is None
    assert 'PRIVATE' not in json.dumps(p) and item['id'] not in json.dumps(p)
    rev=mutate(ot,rev,'content_posts','qa-post',{**post,'caption':'QA NEW DRAFT'})['result']['revision']
    assert public()[0]['payload']['posts'][0]['caption']=='QA published caption'
    # unconfirmed price never exposed; explicit verified test price expiry applies in public projection.
    past=(datetime.date.today()-datetime.timedelta(days=2)).isoformat()
    rev=mutate(ot,rev,'catalog_products','qa-product',{**product,'price_confirmed':True,'price_valid_until':past})['result']['revision']
    api('cmsPublish',[rev],ot)
    assert public()[0]['payload']['catalog_products'][0]['price_idr'] is None
    print('PASS real API draft/publish, stale revision, public REST, no internal fields or unverified/expired prices',flush=True)
    # Server refuses consent-less upload. Test signed upload of tiny QA-only PNG.
    api('cmsPrepareImage',['image/png',68,False],ot,expected=400)
    res=api('cmsPrepareImage',['image/png',68,True],ot)['result']
    png=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XvZkAAAAASUVORK5CYII=')
    from urllib.parse import quote
    path=res['path']
    http('/storage/v1/object/upload/sign/pf-website-media/'+path+'?token='+quote(res['token'],safe=''),'PUT',png,expected=[200,201],headers={'Content-Type':'image/png','x-upsert':'false'})
    assert http('/storage/v1/object/public/pf-website-media/'+path,raw=True)==png
    http('/storage/v1/object/pf-website-media/qa-unauthorized.png','POST',png,expected=[400,401,403],headers={'Content-Type':'image/png'})
    print('PASS signed PNG upload and public retrieval; anonymous upload denied',flush=True)
    # Export public response only for the front-end contract replay before cleanup.
    open('/tmp/pf-stage-public-qa.json','w').write(json.dumps(public()))
    for group,id in [('site_strings','home.hero.title'),('content_posts','qa-post'),('content_posts','qa-draft'),('catalog_products','qa-product')]:
        rev=mutate(ot,rev,group,id,None)['result']['revision']
    api('cmsPublish',[rev],ot)
    p=public()[0]['payload']; assert not p['posts'] and not p['catalog_products'] and not p['strings']
    print('PASS fixture removed; empty published snapshot remains, no business data published',flush=True)
