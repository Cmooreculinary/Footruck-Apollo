from playwright.sync_api import sync_playwright
from pathlib import Path
import os,sys,subprocess,tempfile
tmp=tempfile.TemporaryDirectory()
output=Path(tmp.name)/'drive.html'
subprocess.run([sys.executable,str(Path(__file__).with_name('build_studio.py')),str(output)],check=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-gpu'])
 for w,h in [(1440,900),(390,844),(1280,720),(1920,1080),(740,360)]:
  p=b.new_page(viewport={'width':w,'height':h});p.set_default_timeout(2000);p.on('pageerror',lambda e:print('ERR',str(e)[:120]));p.goto(output.as_uri())
  print(w,len(p.frames),p.locator('article').count(),p.locator('#report').text_content()[:60])
  for n in range(13):
   p.select_option('header select',str(n));p.wait_for_function('n=>!document.querySelectorAll("article")[n].hidden',arg=n)
   if n==7:
    p.click('#shop');f=p.frames[-1];assert f.locator('#cards article').count()>0;p.click('#catalogWindow button')
   if n==12:p.wait_for_timeout(350);p.screenshot(path=str(output.with_suffix('.png')))
   assert p.evaluate("""()=>{let r=document.querySelector('#buy').getBoundingClientRect();return r.bottom<=document.querySelector('footer').getBoundingClientRect().top+1&&document.querySelector('#stage').offsetHeight>10&&r.height>45}"""),n
  p.evaluate("""()=>{document.querySelectorAll('#buy input').forEach(i=>{if(i.type==='checkbox')i.checked=true;else i.value=i.type==='text'?'Yes':'0'});document.querySelector('#provider').selectedIndex=1;['price','cost','orders'].forEach((id,i)=>document.getElementById(id).value=[101,100,1][i]);const g=s=>[...document.querySelectorAll('#buy label')].find(l=>l.innerText.includes(s))?.querySelector('input');g('Truck cash').value=2000000;g('Cash available').value=2000000;g('Trading days').value=1;window.refreshBuyer()}""")
  print(p.inner_text('#report')[:175])
  assert 'WAIT' in p.inner_text('#report')
  p.evaluate("""()=>{const g=s=>[...document.querySelectorAll('#buy label')].find(l=>l.textContent.includes(s))?.querySelector('input');for(const [k,v] of Object.entries({'Truck cash':500000,'Cash available':1500000,'Trading days':25,'Minimum reserve':300000,'Orders lost':20,'Cost increase':10,'Additional kitchen':50000}))g(k).value=v;for(const [id,v] of Object.entries({owner:30000,peak:150,gross:5000,laden:3500,price:190,cost:70,orders:80}))document.getElementById(id).value=v;window.refreshBuyer()}""")
  print(p.inner_text('#report')[:160])
  assert 'BUY candidate' in p.inner_text('#report')
  assert p.evaluate('Array.from(document.fonts).filter(f=>f.status==="loaded").length')>=3
  p.click('#buy article:not([hidden]) button');assert p.url.endswith('#buyer-review')
  f.evaluate("""()=>{db.cart['178SSUC27RHC']=1;db.shared=0;render()}""")
  assert 'US electrical' in p.inner_text('#report')
  f.evaluate("""()=>{db.cart={'1463173290':1};db.details['1463173290']={fees:[0,0,0,0,0]};render();render()}""")
  assert '559,000' in p.inner_text('#report')
  if w==1440:p.pdf(path=str(output.with_suffix('.pdf')))
  p.close()
