import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from config import BASE_URL, SHOTS_DIR, finish
from playwright.sync_api import sync_playwright
URL=BASE_URL
fails=[]
def check(c,m):
    print(('PASS ' if c else 'FAIL ')+m)
    if not c: fails.append(m)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1240,'height':900}); errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto(URL+'?now=2026-12-21T10:42&nostorage=1'); pg.wait_for_timeout(300)
    st=pg.evaluate('clinicDemo.getState()'); A=[a for a in st['data']['appointments'] if a['date']=='2026-12-21']
    d15=[a for a in A if a['duration']==15 and a['status']=='confirmed'][0]
    blk=pg.locator('#appt-'+d15['id']).locator('xpath=..')
    check(blk.locator('.pill').is_hidden() and blk.locator('.appt-action').is_visible(),'d15 shows one control')
    check(pg.get_attribute('#appt-'+d15['id'],'title').startswith(pg.evaluate('n=>n',[c for c in st['data']['clients'] if c['id']==d15['clientId']][0]['firstName'])),'d15 tooltip full name')
    check(pg.locator('.appt.up-next').count()>=1,'up-next present')
    # grid top row not under header
    gs=pg.evaluate('(()=>{const g=document.getElementById("grid-scroll");return [g.scrollTop % 56]})()'); check(gs[0]==0,'scroll snapped to half-hour line')
    # dialog status menu
    pg.click('#appt-'+d15['id']); pg.wait_for_timeout(250)
    check(pg.locator('.appt.is-selected').count()==1,'selected outline')
    pg.click('#bk-status-btn'); pg.wait_for_timeout(200)
    items=pg.locator('#status-menu [role=menuitem]').all_inner_texts(); print('   items',items)
    check(pg.evaluate('document.getElementById("status-menu").parentElement.id')=='booking-dialog' and 'Cancelled' in items,'menu inside dialog')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
    check(pg.evaluate('document.getElementById("booking-dialog").open') and pg.evaluate('document.activeElement.id')=='bk-status-btn','esc closes menu only')
    pg.click('#bk-status-btn'); pg.wait_for_timeout(200); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    a=[x for x in pg.evaluate('clinicDemo.getState()')['data']['appointments'] if x['id']==d15['id']][0]
    check(a['status']=='checked_in' and not pg.evaluate('document.getElementById("booking-dialog").open'),'status changed from dialog, dialog closed')
    check(pg.evaluate('document.activeElement.id')=='appt-'+d15['id'],'focus back to block')
    check(pg.locator('.appt.is-selected').count()==0,'selection cleared')
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(100)
    # error toast style
    pg.evaluate('location.hash="#reminders"'); pg.wait_for_timeout(100)
    check(pg.locator('#kpi-revenue').count()==0,'nav ok')
    pg.evaluate('location.hash="#stats"'); pg.wait_for_timeout(100)
    t=pg.locator('#kpi-revenue').evaluate('e=>e.textContent'); check(t.startswith('Done $') and ' · Projected $' in t,'revenue text '+t)
    pg.evaluate('location.hash="#clients"'); pg.wait_for_timeout(100); pg.click('#book-new-client'); pg.wait_for_timeout(250)
    check(pg.evaluate('document.activeElement.id')=='bk-first','book new client opens new mode')
    pg.keyboard.press('Escape')
    # phone fold
    pg2=b.new_page(viewport={'width':375,'height':812}); pg2.goto(URL+'?now=2026-12-21T10:42&nostorage=1'); pg2.wait_for_timeout(300)
    check(pg2.evaluate('window.scrollY')==0,'phone no auto-scroll')
    check(pg2.locator('#earlier-details').count()==1 and not pg2.evaluate('document.getElementById("earlier-details").open'),'earlier fold closed: '+pg2.locator('#earlier-summary').inner_text())
    pg2.click('#earlier-summary'); pg2.wait_for_timeout(50)
    btn=pg2.locator('#earlier-details .appt-body').first; bid=btn.get_attribute('id'); btn.click(); pg2.wait_for_timeout(250); pg2.keyboard.press('Escape'); pg2.wait_for_timeout(100)
    check(pg2.evaluate('document.getElementById("earlier-details").open') and pg2.evaluate('document.activeElement.id')==bid,'fold stays open, focus returns')
    # reduced motion: just-changed has no animation
    pg3=b.new_page(viewport={'width':1240,'height':900}, reduced_motion='reduce'); pg3.goto(URL+'?now=2026-12-21T10:42&nostorage=1'); pg3.wait_for_timeout(300)
    pg3.locator('.appt.up-next .appt-action').first.click(); pg3.wait_for_timeout(50)
    check(pg3.evaluate('[...document.querySelectorAll(".just-changed")].every(e=>getComputedStyle(e).animationName==="none")') and pg3.locator('.just-changed').count()==1,'just-changed no anim under reduced motion')
    print('errors',errs); check(not errs,'no errors')
    b.close()
finish(fails)
