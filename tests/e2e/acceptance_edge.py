import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from config import BASE_URL, SHOTS_DIR, finish
import json
from playwright.sync_api import sync_playwright
URL=BASE_URL
OUT=os.path.join(SHOTS_DIR, '')
os.makedirs(OUT, exist_ok=True)
fails=[]
def check(c,m):
    print(('PASS ' if c else 'FAIL ')+m)
    if not c: fails.append(m)
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':1240,'height':900}); pg=ctx.new_page(); errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    Q='?now=2026-12-21T10:42'
    pg.goto(URL+Q); pg.wait_for_timeout(300)
    st=pg.evaluate('clinicDemo.getState()'); t=[a for a in st['data']['appointments'] if a['date']=='2026-12-21' and a['status']=='confirmed']
    pg.click('#appt-%s-action'%t[0]['id']); pg.wait_for_timeout(100)
    raw=json.loads(pg.evaluate('localStorage.getItem("clinic-demo:v1")'))
    check(raw['version']==1 and raw['anchorDate']=='2026-12-21','AC34 key shape')
    pg.reload(); pg.wait_for_timeout(300)
    a=[x for x in pg.evaluate('clinicDemo.getState()')['data']['appointments'] if x['id']==t[0]['id']][0]
    check(a['status']=='checked_in','AC34 survives reload')
    check(pg.evaluate('clinicDemo.getState().canUndo')==False,'undo cleared on reload')
    pg.evaluate('(()=>{const r=JSON.parse(localStorage.getItem("clinic-demo:v1"));r.anchorDate="2026-12-20";localStorage.setItem("clinic-demo:v1",JSON.stringify(r))})()')
    pg.reload(); pg.wait_for_timeout(300)
    check('Sample data refreshed for today' in pg.locator('#toast-status').inner_text(),'AC35 refreshed toast')
    a=[x for x in pg.evaluate('clinicDemo.getState()')['data']['appointments'] if x['id']==t[0]['id']][0]
    check(a['status']=='confirmed','AC35 regenerated')
    pg.evaluate('localStorage.setItem("clinic-demo:v1","{not json")'); pg.reload(); pg.wait_for_timeout(300)
    check(pg.locator('.grid-head').count()==1,'AC36 corrupt json ok')
    # reset
    pg.click('#appt-%s-action'%t[0]['id']); pg.wait_for_timeout(50)
    pg.click('#reset-btn'); pg.wait_for_timeout(100)
    check(pg.evaluate('document.activeElement.id')=='cf-keep','reset dialog focus')
    pg.screenshot(path=OUT+'1240-reset-dialog.png')
    pg.click('#cf-reset'); pg.wait_for_timeout(150)
    a=[x for x in pg.evaluate('clinicDemo.getState()')['data']['appointments'] if x['id']==t[0]['id']][0]
    check(a['status']=='confirmed' and not pg.evaluate('clinicDemo.getState().canUndo') and 'Demo data reset' in pg.locator('#toast-status').inner_text(),'AC38 reset')
    check(pg.evaluate('document.activeElement.id')=='reset-btn','focus back to reset btn')
    # theme
    pg.click('#theme-btn'); check(pg.evaluate('document.documentElement.dataset.theme')=='light','theme light')
    pg.click('#theme-btn'); check(pg.evaluate('document.documentElement.dataset.theme')=='dark','theme dark')
    pg.reload(); pg.wait_for_timeout(200); check(pg.evaluate('document.documentElement.dataset.theme')=='dark' and 'Dark' in pg.locator('#theme-btn').inner_text(),'AC39 theme remembered')
    pg.click('#theme-btn'); check(pg.evaluate('document.documentElement.getAttribute("data-theme")') is None,'back to system')
    # shortcuts dialog
    pg.locator('body').click(position={'x':5,'y':5}); pg.keyboard.press('?'); pg.wait_for_timeout(100)
    check(pg.evaluate('document.getElementById("shortcuts-dialog").open'),'? opens shortcuts')
    pg.screenshot(path=OUT+'1240-shortcuts.png')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(50); check(not pg.evaluate('document.getElementById("shortcuts-dialog").open'),'esc closes shortcuts')
    # booking dialog with errors screenshot
    pg.keyboard.press('n'); pg.wait_for_timeout(100); pg.click('#bk-save'); pg.wait_for_timeout(50)
    pg.mouse.click(20,450); pg.wait_for_timeout(50); check(not pg.evaluate('document.getElementById("booking-dialog").open'),'clean backdrop closes')
    pg.keyboard.press('n'); pg.wait_for_timeout(100); pg.fill('#bk-notes','x'); pg.click('#bk-save'); pg.wait_for_timeout(50)
    pg.screenshot(path=OUT+'1240-booking-errors.png')
    # backdrop click with dirty: should stay open
    pg.mouse.click(20,450); pg.wait_for_timeout(50)
    check(pg.evaluate('document.getElementById("booking-dialog").open'),'dirty? backdrop keeps open (dirty=%s)'%pg.evaluate('1'))
    pg.keyboard.press('Escape')
    # status menu screenshot
    conf=[x for x in pg.evaluate('clinicDemo.getState()')['data']['appointments'] if x['date']=='2026-12-21' and x['status']=='checked_in'][0]
    pg.click('#appt-%s-status'%conf['id']); pg.wait_for_timeout(50)
    pg.keyboard.press('ArrowDown'); 
    pg.screenshot(path=OUT+'1240-status-menu.png')
    pg.mouse.click(120,700); pg.wait_for_timeout(50)
    check(pg.locator('#status-menu').is_hidden(),'click outside closes menu')
    # edit dialog screenshot
    pg.click('#appt-'+conf['id']); pg.wait_for_timeout(100); pg.screenshot(path=OUT+'1240-edit-dialog.png')
    pg.keyboard.press('Escape')
    ctx.close()
    # phone dialog
    ctx=b.new_context(viewport={'width':375,'height':812}, has_touch=True); pg=ctx.new_page()
    pg.goto(URL+Q); pg.wait_for_timeout(300); pg.click('#new-booking'); pg.wait_for_timeout(100)
    bb=pg.locator('#booking-dialog').bounding_box(); check(bb['width']==375 and abs(bb['height']-812)<2,'AC40 fullscreen dialog %s'%bb)
    fs=pg.evaluate('getComputedStyle(document.getElementById("bk-first")).fontSize'); check(fs=='16px','16px inputs')
    pg.screenshot(path=OUT+'375-booking.png')
    small=pg.evaluate('''()=>{const out=[];document.querySelectorAll('button,a,input,select,summary').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&r.height&&e.offsetParent!==null&&(r.height<44||r.width<44)&&!e.closest('.appt'))out.push(e.id||e.className||e.tagName)});return out}''')
    print('   small targets in dialog view:', small[:20])
    pg.keyboard.press('Escape'); pg.wait_for_timeout(50)
    small=pg.evaluate('''()=>{const out=[];document.querySelectorAll('button,a,input,select,summary').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&r.height&&getComputedStyle(e).visibility!=='hidden'&&e.offsetParent!==null&&(r.height<44)&&!e.closest('dialog'))out.push((e.id||e.className||e.tagName)+':'+Math.round(r.height))});return out}''')
    print('   small targets on page:', small[:20])
    ctx.close()
    # reduced motion
    ctx=b.new_context(viewport={'width':1240,'height':900}, reduced_motion='reduce'); pg=ctx.new_page(); pg.goto(URL+Q); pg.wait_for_timeout(200)
    pg.click('#new-booking'); an=pg.evaluate('getComputedStyle(document.getElementById("booking-dialog")).animationName'); check(an=='none','AC42 reduced motion '+an)
    ctx.close()
    # AC25 midnight
    ctx=b.new_context(viewport={'width':1240,'height':900}); pg=ctx.new_page(); pg.goto(URL+'?now=2026-12-20T23:59&nostorage=1'); pg.wait_for_timeout(300)
    check(pg.locator('#day-today').is_disabled() and pg.locator('#now-line').count()==0,'pre-midnight: Today disabled, no now-line after closing')
    pg.wait_for_timeout(61500)
    check((not pg.locator('#day-today').is_disabled()) and pg.locator('#today-title').inner_text()=='Sunday, December 20, 2026' and pg.locator('#now-line').count()==0,'AC25 after midnight')
    print('errors',errs); check(not errs,'no errors')
    b.close()
finish(fails)
