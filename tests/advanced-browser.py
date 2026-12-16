"""Offline browser interaction and simulation checks, no physical webcam."""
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
  if view not in ('live','history','settings') and not page.locator('#extra-tools').evaluate('e=>e.open'):
   page.locator('#extra-tools summary').click()
  page.locator(f'[data-view="{view}"]').click()
 for v in ('overview','live','history','coach','settings','assessment','exercise','demo','technical'):
  navigate(v);assert page.locator(f'#view-{v}').is_visible();assert page.locator('.view:visible').count()==1;print('PASS navigation',v)
 navigate('overview');page.screenshot(path='/tmp/pv-overview.png');page.locator('[data-view="live"]').click();page.screenshot(path='/tmp/pv-live.png');assert page.locator('#start-camera').bounding_box()['y']<768
 print('PASS desktop layout / start control visible')
 page.locator('#view-front').click();page.locator('#view-profile').click();page.locator('#reference-toggle').check();print('PASS visualization controls while 3D CDN blocked')
 navigate('assessment');page.locator('[data-check="Monitor"]').check();page.locator('#assessment-save').click();assert page.locator('#assessment-score').inner_text()=='1/5';print('PASS assessment')
 navigate('coach');page.locator('[data-question]').first.click();assert 'No recorded deviations' in page.locator('#coach-answer').inner_text();print('PASS context-aware empty-state coach')
 navigate('demo');page.locator('[data-scenario="good"]').click();page.wait_for_function("document.querySelector('#demo-status').textContent==='GOOD'");page.locator('[data-scenario="neck"]').click();page.wait_for_function("document.querySelector('#demo-status').textContent==='INCORRECT'");page.wait_for_function("Number(document.querySelector('#demo-alerts').textContent)>0");print('PASS simulated landmark measurement and sustained alert')
 page.locator('[data-scenario="good"]').click();page.wait_for_function("document.querySelector('#demo-events').textContent.includes('Returned to acceptable')");page.screenshot(path='/tmp/pv-demo.png');print('PASS correction response in simulator')
 with page.expect_download() as dl:page.locator('#demo-export').click()
 assert dl.value.suggested_filename=='SIMULATED-posturevision.json';print('PASS labelled demo export')
 page.locator('[data-view="history"]').click();assert page.locator('#history-count').inner_text()=='0';print('PASS real/demo isolation')
 page.locator('[data-days="30"]').click();assert page.locator('#filter-label').inner_text()=='Last 30 days';print('PASS analytics period filter')
 navigate('exercise');page.evaluate("Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:()=>Promise.reject(new DOMException('test denial','NotAllowedError'))}})");page.locator('#exercise-start').click();page.wait_for_function("document.querySelector('#exercise-feedback').textContent.includes('Camera unavailable')");print('PASS exercise permission failure handling')
 assert not errors,errors;print('PASS no uncaught JS errors with external dependencies blocked');b.close()
