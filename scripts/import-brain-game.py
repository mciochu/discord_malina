"""Import only structured facts from pinned genshin-db English JSON files.
No execution of upstream code, no descriptions, stories, images or voices.
"""
import concurrent.futures, json, re, sys, time
from pathlib import Path
import urllib.request
ROOT=Path(__file__).resolve().parents[1]
API='https://api.github.com/repos/theBowja/genshin-db'
BASE='https://raw.githubusercontent.com/theBowja/genshin-db/'
ref=sys.argv[1] if len(sys.argv)>1 else '9388a11633b8a1d286b78742f4c93635cf7d8b89'
if not re.fullmatch(r'[a-f0-9]{40}',ref):raise SystemExit('Pass a pinned commit SHA')
def fetch(url):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Malina-facts-import/1.0'}),timeout=15) as r:
                data=r.read(2_000_001)
                if len(data)>2_000_000:raise ValueError('Oversized source')
                return json.loads(data)
        except Exception:
            if attempt==2:raise
            time.sleep(.5*(attempt+1))
def label(v):
    return v if isinstance(v,str) and 0<len(v)<=100 and not re.search(r'[<>@\x00-\x1f]',v) else None
def sums(costs, pattern=r"ascend[1-6]"):
    res={}
    for k,items in (costs or {}).items():
        if not re.fullmatch(pattern,k) or not isinstance(items,list):continue
        for i in items:
            n=label(i.get('name'));c=i.get('count')
            if n and isinstance(c,int) and 0<=c<=100000000:res[n]=res.get(n,0)+c
    return res
def transform(group,row):
    name=label(row.get('name'));i=row.get('id')
    if not name or not isinstance(i,int):return None
    d={'id':str(i),'name':name}
    if group=='talents':
        d['talents']={k:n for k in ('combat1','combat2','combat3') if (n:=label((row.get(k) or {}).get('name')))}
        d['talentCosts']=sums(row.get('costs'),r'lvl(?:[2-9]|10)')
        return d
    if group=='artifacts':
        d['rarities']=[x for x in row.get('rarityList',[]) if x in range(1,6)]
        d['pieces']={k:n for k in ('flower','plume','sands','goblet','circlet') if (n:=label((row.get(k) or {}).get('name')))}
    else:
        for k in ('weaponType','elementText','region','affiliation','substatText','constellation','birthdaymmdd'):
            if (v:=label(row.get(k))):d[k]=v
        if row.get('rarity') in range(1,6):d['rarity']=row['rarity']
        if group=='weapons':
            if isinstance(row.get('baseAtkValue'),(int,float)):d['baseAtk']=round(row['baseAtkValue'])
            if (v:=label(row.get('mainStatText'))):d['substatText']=v
            if (v:=label(row.get('baseStatText'))):d['baseStatText']=v
        d['costs']=sums(row.get('costs'))
    return d
groups=['characters','weapons','artifacts','talents']
files=[]
for group in groups:
    path='src/data/English/'+group
    data=fetch(API+'/contents/'+path+'?ref='+ref)
    for x in data:
        if x.get('type')=='file' and re.fullmatch(r'[a-zA-Z0-9_.-]+\.json',x['name']):
            files.append((group,path+'/'+x['name']))
print('Downloading',len(files),'bounded JSON fact records',flush=True)
def get(item):
    group,path=item
    return group,transform(group,fetch(BASE+ref+'/'+path))
result={g:[] for g in groups}
with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
    for group,row in ex.map(get,files):
        if row:result[group].append(row)
for group,rows in result.items():
    rows.sort(key=lambda x:(x['name'],x['id']))
    if len(rows)<{'characters':120,'weapons':250,'artifacts':60,'talents':120}[group]:raise ValueError('Incomplete '+group)
    print(group,len(rows),flush=True)
if not any(x['name']=='Furina' and x['elementText']=='Hydro' for x in result['characters']):raise ValueError('Invalid sentinel')
talents={}
for x in result.pop('talents'):
    key=x['name'].casefold()
    talents[key]=None if key in talents else x
for c in result['characters']:
    t=talents.get(c['name'].casefold())
    if t:
        for key in ('talents','talentCosts'):c[key]=t[key]
if not any(c['name']=='Furina' and c.get('talentCosts',{}).get('Mora')==1652500 for c in result['characters']):raise ValueError('Missing talent cost sentinel')
out={'source':'https://github.com/theBowja/genshin-db','revision':ref,**result}
p=ROOT/'web/brain-game-data.js';tmp=p.with_suffix('.tmp')
tmp.write_text('// Generated structured facts, no game narrative. See scripts/import-brain-game.py.\nexport default '+json.dumps(out,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8')
tmp.replace(p)
print('Snapshot bytes',p.stat().st_size,flush=True)
