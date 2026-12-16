"""Offline browser interaction and three-page navigation checks, no physical webcam."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1]
html=(root/'index.html').read_text().replace('<script defer src="js/browser.bundle.js"></script>','').replace('<link rel="stylesheet" href="styles.css">','<style>'+(root/'styles.css').read_text()+'</style>')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':1366,'height':768},accept_downloads=True)
 page.route('https://**/*',lambda route:route.abort())
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(html);page.evaluate('''() => {const d=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k)}});window.confirm=()=>true;}''');page.add_script_tag(content=(root/'js/browser.bundle.js').read_text());page.wait_for_function("document.querySelector('#startup-status').dataset.state==='ready'")
 def navigate(view):
  page.locator(f'[data-view="{view}"]').click()
 for v in ('live','history','settings'):
  navigate(v);assert page.locator(f'#view-{v}').is_visible();assert page.locator('.view:visible').count()==1;print('PASS navigation',v)
 navigate('live');page.screenshot(path='/tmp/pv-live.png');assert page.locator('#start-camera').bounding_box()['y']<768
 print('PASS desktop layout / start control visible')
 page.locator('#view-front').click();page.locator('#view-profile').click();page.locator('#reference-toggle').check();print('PASS visualization controls while 3D CDN blocked')
 assert page.locator('[data-view]').count()==3;assert page.locator('#extra-tools,.sidebar-bottom').count()==0;print('PASS three-page sidebar')
 page.locator('[data-view="history"]').click();assert page.locator('#history-count').inner_text()=='0';print('PASS empty history')
 page.locator('[data-days="30"]').click();assert page.locator('#filter-label').inner_text()=='Last 30 days';print('PASS analytics period filter')
 page.evaluate("window.location.hash='demo'");page.wait_for_function("!document.querySelector('#view-live').hidden");print('PASS old route redirects to monitor')
 assert not errors,errors;print('PASS no uncaught JS errors with external dependencies blocked');b.close()
