"""Run after python build_studio.py with Playwright Chromium installed."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

def exercise(browser,width,height,mode):
    ctx=browser.new_context(viewport={"width":width,"height":height},reduced_motion="reduce", offline=True)
    page=ctx.new_page()
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    if mode=="broken":
        page.add_init_script("""if (window===top) {
            const key='apollo.ph.studio.2';
            let data=JSON.parse(localStorage.getItem(key));
            if(data) {data[data.length-1]='[]';localStorage.setItem(key,JSON.stringify(data))}
        }""")
    if mode=="blocked":
        page.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw new Error('storage disabled')}})")
    page.goto(Path(__file__).with_name("Apollo-PH.html").resolve().as_uri())
    page.set_default_timeout(3500)
    nav=page.get_by_label("Jump to a module")
    def go(n):
        nav.select_option(str(n))
        page.wait_for_function("n=>document.querySelectorAll('article')[n]?.hidden===false",arg=n)
    for n in range(13):
        go(n)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(n,width)
    go(0)
    for i in range(8):
        page.locator("#fleet button").nth(i).click()
        page.wait_for_function("()=>source!==null")
    page.locator('#concept').select_option(index=2)
    go(8)
    for key,val in [('qr','60'),('qfee','2'),('card','40'),('cfee','3')]:
        page.locator('#'+key).fill(val)
    go(3)
    for key,val in [('price','100'),('cost','40'),('orders','100'),('fixed','760')]:
        page.locator('#'+key).fill(val)
    page.locator('#fixed').blur()
    assert '₱5,000' in page.locator('#result').inner_text()
    go(8)
    page.locator('#card').fill('41')
    assert 'Payment shares exceed 100%' in page.locator('#report').text_content()
    assert 'BUY candidate' not in page.locator('#report').text_content()
    page.locator('#card').fill('40')
    go(3)
    page.locator('#orders').fill('2.5')
    assert 'Enter valid' in page.locator('#result').inner_text()
    page.locator('#orders').fill('100')
    page.locator('#orders').blur()
    if mode=='blocked':
        assert 'Session only' in page.locator('#savedPlan').text_content()
    else:
        page.reload()
        assert not errors,errors
        assert page.locator('#price').input_value()=='100'
        assert page.locator('#concept').evaluate('e=>e.selectedIndex')==2
        assert '₱5,000' in page.locator('#result').inner_text()
    assert not errors,errors
    ctx.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None)
        for case in [(390,844,'normal'),(1440,900,'normal'),(360,800,'blocked'),(390,844,'broken')]:
            exercise(b,*case)
            print('PASS',case,flush=True)
        b.close()
