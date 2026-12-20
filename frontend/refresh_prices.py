"""Run python refresh_prices.py in frontend to refresh public/kitchen-pricing.html.
Only reads configured supplier product pages. No accounts or user URLs.
Failures keep the dated last observation. Review changes before publishing.
"""
from datetime import datetime, timezone
from html import unescape
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
import json, re, time
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent
PAGE = ROOT / 'public/kitchen-pricing.html'
FX = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml'
SOURCES = json.loads((ROOT/'pricing_sources.json').read_text())
class Direct(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

def download(url):
    request = Request(url, headers={'User-Agent':'ApolloCatalog/1.0'})
    with build_opener(Direct()).open(request, timeout=15) as r:
        raw = r.read(6000001)
    if len(raw)>6000000:
        raise ValueError('Oversized response')
    return raw.decode('utf-8')

def parse(group, url, get=download):
    u = urlsplit(url)
    if u.scheme!='https' or u.query or u.fragment:
        raise ValueError('Invalid product URL')
    base = dict(group=group, url=url, condition='New', date=datetime.now(timezone.utc).date().isoformat())
    if u.netloc=='www.webstaurantstore.com' and u.path.endswith('.html'):
        body = get(url)
        def meta(key):
            hits = re.findall(r'<meta property="og:'+key+r'" content="([^"]+)"',body)
            if len(hits)!=1:
                raise ValueError('Missing or ambiguous '+key)
            return unescape(hits[0])
        price = meta('price:amount')
        if meta('price:currency')!='USD' or not re.fullmatch(r'\d+\.\d\d',price):
            raise ValueError('Unexpected amount or currency')
        sku = Path(u.path).stem
        if sku.lower() not in body.lower():
            raise ValueError('SKU missing')
        return [dict(base, id=sku, name=meta('title'), price=float(price), currency='USD',
                     seller='WebstaurantStore', city='US online')]
    if u.netloc!='www.manilakitchens.com' or not u.path.startswith('/products/'):
        raise ValueError('Unknown supplier')
    product = json.loads(get(url+'.js'))
    if product['handle']!=u.path.split('/')[-1]:
        raise ValueError('Product mismatch')
    rows=[]
    for v in product['variants']:
        if not v['available']:
            continue
        name=product['title']
        if v['title']!='Default Title':
            name+=' · '+v['title']
        rows.append(dict(base,id=str(v['id']),url=url+'?variant='+str(v['id']),name=name,
                         seller='Manila Kitchens',city='Pasig',price=v['price']/100,currency='PHP'))
    return rows

def rates(get=download):
    root=ET.fromstring(get(FX))
    day=next(n for n in root.iter() if 'time' in n.attrib)
    values={n.get('currency'):float(n.get('rate')) for n in day}
    values['EUR']=1
    if not {'PHP','USD'}<=values.keys() or not all(0<v<1e7 for v in values.values()):
        raise ValueError('Invalid exchange rates')
    return dict(date=day.get('time'),rates=values)

def update(page=PAGE,get=download,delay=1):
    text=page.read_text(encoding='utf8')
    tag='<script type="application/json" id="catalog">'
    start=text.index(tag)+len(tag)
    end=text.index('</script>',start)
    data=json.loads(text[start:end])
    old={r['id']:r for r in data['rows']}
    rows=[r for r in old.values() if r['condition']=='Used']
    failures=0
    for group,url in SOURCES:
        time.sleep(delay)
        try:
            batch=parse(group,url,get)
            for row in batch:
                prior=old.get(row['id'])
                if not 0<row['price']<100000000 or not row['name']:
                    raise ValueError('Invalid product')
                if prior:
                    if not 0.3<row['price']/prior['price']<3:
                        raise ValueError('Review large price change')
                    if prior['price']!=row['price']:
                        row.update(previous=prior['price'],previousDate=prior['date'])
                    elif 'previous' in prior:
                        row.update(previous=prior['previous'],previousDate=prior['previousDate'])
            rows.extend(batch)
        except Exception as exc:
            failures+=1
            print(url,exc)
            rows.extend(dict(r,stale=True) for r in old.values() if r['url'].split('?')[0]==url)
    try:
        data['fx']=rates(get)
    except Exception as exc:
        failures+=1
        print('FX retained',exc)
    data['rows']=rows
    if not data.get('fx') or len({r['id'] for r in rows})!=len(rows):
        raise ValueError('Missing exchange rates or duplicate IDs')
    temp=page.with_suffix('.tmp')
    temp.write_text(text[:start]+json.dumps(data,ensure_ascii=False).replace('<',r'\u003c')+text[end:],encoding='utf8')
    temp.replace(page)
    print(len(rows),'offers;',failures,'sources require review')
    return failures

if __name__=='__main__':
    raise SystemExit(bool(update()))
