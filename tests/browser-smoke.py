"""Browser click smoke test (requires Python Playwright and Chromium).
Runs the shipped HTML and bundle in an isolated test document; does not require a webcam.
"""
from pathlib import Path
import re, os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
html=(root/'index.html').read_text()
html=re.sub(r'<script defer src="js/browser.bundle.js"></script>','',html)
html=html.replace('<link rel="stylesheet" href="styles.css">','<style>'+ (root/'styles.css').read_text()+'</style>')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(accept_downloads=True)
    errors=[]; page.on('pageerror',lambda e: errors.append(str(e)))
    # Simulate available browser storage, as about:blank has no storage origin.
    page.set_content(html)
    page.evaluate('''() => {const records=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,String(v)),removeItem:k=>records.delete(k)}});window.confirm=()=>true;}''')
    page.add_script_tag(content=(root/'js/browser.bundle.js').read_text())
    page.wait_for_function("document.querySelector('#startup-status').dataset.state==='ready'")
    print('PASS startup')
    assert page.locator('#view-live').is_visible()
    assert not page.locator('html').evaluate("e=>e.classList.contains('dark')")
    assert not page.locator('#extra-tools').evaluate('e=>e.open')
    assert page.locator('#camera-stage').is_visible() and page.locator('#save-session').is_visible()
    print('PASS white monitor-first layout and nearby save')
    def navigate(view):
        if view not in ('live','history','settings') and not page.locator('#extra-tools').evaluate('e=>e.open'):
            page.locator('#extra-tools summary').click()
        page.locator(f'[data-view="{view}"]').click()
    for view in ('history','coach','settings','live'):
        navigate(view)
        assert page.locator(f'#view-{view}').is_visible()
        assert page.locator('.view:visible').count()==1
        print('PASS navigate',view)
    page.locator('#view-live [data-go="settings"]').click();assert page.locator('#view-settings').is_visible();print('PASS calibration navigation')
    assert not page.locator('html').evaluate("e=>e.classList.contains('dark')");print('PASS white theme in settings')
    page.locator('#threshold').evaluate("e=>{e.value='20';e.dispatchEvent(new Event('input'))}");assert page.locator('#threshold-value').inner_text()=='20°';print('PASS threshold')
    navigate('coach');page.locator('#break-minutes').fill('1');page.locator('#break-minutes').press('Tab');page.locator('#break-start').click();assert page.locator('#break-start').inner_text()=='Pause timer';page.locator('#break-start').click();assert page.locator('#break-start').inner_text()=='Resume timer';page.locator('#break-reset').click();assert page.locator('#break-clock').inner_text()=='01:00';print('PASS break timer')
    # Test save/export/delete using deliberately injected test measurements only.
    page.locator('[data-view="live"]').click();page.evaluate("postureVision.session.tick(0,'GOOD');postureVision.session.tick(200,'GOOD')");page.wait_for_function("!document.querySelector('#save-session').disabled");page.locator('#save-session').click();assert 'successfully' in page.locator('#save-message').inner_text();page.locator('[data-view="history"]').click();assert page.locator('#history-count').inner_text()=='1';print('PASS session save')
    with page.expect_download() as dl: page.locator('#download-csv').click()
    assert dl.value.suggested_filename=='posturevision-sessions.csv';print('PASS CSV export')
    page.locator('#clear-history').click();assert page.locator('#history-count').inner_text()=='0';print('PASS clear history')
    # No physical webcam; verify visible permission-error handling instead.
    page.locator('[data-view="live"]').click();page.evaluate("Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:()=>Promise.reject(new DOMException('test denial','NotAllowedError'))}})");page.locator('#start-camera').click();page.wait_for_function("document.querySelector('#status-title').textContent==='CAMERA PROBLEM'");assert 'permission was denied' in page.locator('#camera-help').inner_text();print('PASS camera click / denied permission')
    assert not errors,errors
    print('PASS no uncaught browser errors');b.close()
