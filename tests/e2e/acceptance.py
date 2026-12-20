import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from config import BASE_URL, SHOTS_DIR, finish
import json, re
from playwright.sync_api import sync_playwright
URL=BASE_URL
fails=[]; 
def check(cond, msg):
    print(('PASS ' if cond else 'FAIL ')+msg)
    if not cond: fails.append(msg)
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':1240,'height':900})
    pg=ctx.new_page(); errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto(URL+'?now=2026-12-21T10:42'); pg.wait_for_timeout(400)
    st=pg.evaluate('clinicDemo.getState()')
    A=st['data']['appointments']; today='2026-12-21'
    t=[a for a in A if a['date']==today]
    check(any(a['status']=='checked_in' for a in t),'AC3 checked_in exists')
    check(all(a['status'] in('done','no_show') for a in t if a['start']+a['duration']<=642),'AC3 ended are done/no_show')
    check(sum(a['status']=='cancelled' for a in t)==1,'today exactly 1 cancelled')
    check(pg.locator('#now-label').inner_text().strip().endswith('10:42 AM'),'now label')
    check(pg.locator('.brand-sub').count()==1 and pg.content().count('Sample data — demo only')==1,'AC5 sample once')
    # block heights
    h45=[a for a in t if a['duration']==45 and a['status']!='cancelled']
    if h45:
        bb=pg.locator('#appt-'+h45[0]['id']).locator('xpath=..').bounding_box()
        check(abs(bb['height']-(3*28-3))<1.5,'AC6 45-min block height %.1f'%bb['height'])
    check(pg.locator('.grid-head .doc-head').count()==4,'AC6 4 columns')
    # AC7 check in
    conf=sorted([a for a in t if a['status']=='confirmed'],key=lambda a:a['start'])[0]
    pg.click('#appt-%s-action'%conf['id']); pg.wait_for_timeout(100)
    a2=[a for a in pg.evaluate('clinicDemo.getState()')['data']['appointments'] if a['id']==conf['id']][0]
    check(a2['status']=='checked_in' and a2['arrivedAt']==642,'AC7 check in one click')
    check('Arrived 10:42 AM' in pg.locator('#appt-%s'%conf['id']).get_attribute('aria-label').replace('arrived','Arrived'),'arrived label')
    focused=pg.evaluate('document.activeElement.id'); check(focused=='appt-%s-action'%conf['id'],'focus kept on action '+focused)
    pg.click('#appt-%s-action'%conf['id']); pg.wait_for_timeout(100)
    a2=[a for a in pg.evaluate('clinicDemo.getState()')['data']['appointments'] if a['id']==conf['id']][0]
    check(a2['status']=='done','AC7 done')
    check(pg.evaluate('document.activeElement.id')=='appt-%s-status'%conf['id'],'focus fallback to pill')
    # AC22 undo via ctrl+z
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(100)
    a2=[a for a in pg.evaluate('clinicDemo.getState()')['data']['appointments'] if a['id']==conf['id']][0]
    check(a2['status']=='checked_in','AC22 ctrl+z undo')
    check(pg.evaluate('clinicDemo.getState().canUndo')==False,'undo slot cleared')
    # AC8 status menu future confirmed
    pg.click('#day-next'); pg.wait_for_timeout(100)
    check(pg.locator('#today-title').inner_text()=='Tuesday, December 22, 2026','next day')
    fut=[a for a in A if a['date']=='2026-12-22' and a['status']=='confirmed'][0]
    pg.click('#appt-%s-status'%fut['id']); pg.wait_for_timeout(50)
    items=pg.locator('#status-menu [role=menuitem]').all_inner_texts()
    check(items==['Cancelled'],'AC8 future menu only Cancelled '+str(items))
    check(pg.get_attribute('#appt-%s-status'%fut['id'],'aria-expanded')=='true','aria-expanded true')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(50)
    check(pg.locator('#status-menu').is_hidden() and pg.evaluate('document.activeElement.id')=='appt-%s-status'%fut['id'],'AC27 menu escape returns focus')
    # AC9 new booking tomorrow 10:00 existing client via dialog
    pg.click('#new-booking'); pg.wait_for_timeout(100)
    check(pg.evaluate('document.activeElement.id')=='bk-client-filter','dialog focus first field')
    pg.fill('#bk-client-filter','zoe'); pg.wait_for_timeout(50)
    pg.select_option('#bk-service','s2')
    # find free doctor at 10:00 on 22nd
    busy={a['doctorId'] for a in A if a['date']=='2026-12-22' and a['status'] in('confirmed','checked_in','done') and a['start']<615 and 600<a['start']+a['duration']}
    free=[d for d in ['d1','d2','d3','d4'] if d not in busy][0]
    pg.select_option('#bk-doctor',free); pg.fill('#bk-date','2026-12-22'); pg.dispatch_event('#bk-date','change')
    pg.select_option('#bk-time','600')
    pg.click('#bk-save'); pg.wait_for_timeout(150)
    st2=pg.evaluate('clinicDemo.getState()')
    new=[a for a in st2['data']['appointments'] if a['date']=='2026-12-22' and a['start']==600 and a['doctorId']==free]
    check(len(new)==1 and not pg.locator('#booking-dialog').evaluate('d=>d.open'),'AC9 booking saved, dialog closed')
    toast=pg.locator('#toast-status').inner_text(); check('Booked Zoë Chen · Tue, Dec 22, 10:00 AM' in toast,'booking toast: '+toast)
    rem=[r for r in st2['data']['reminders'] if r['appointmentId']==new[0]['id']]
    check(len(rem)==1 and rem[0]['status']=='pending' and rem[0]['scheduledAt']=='2026-12-21T10:42','reminder scheduledAt max(now) '+str(rem))
    check(pg.locator('#appt-'+new[0]['id']).count()==1,'appears in grid')
    check(pg.evaluate('document.activeElement.id')=='appt-'+new[0]['id'],'focus on new appt')
    # AC10 empty submit
    pg.click('#new-booking'); pg.wait_for_timeout(50)
    pg.select_option('#bk-time','')
    pg.click('#bk-save'); pg.wait_for_timeout(50)
    errtxt=pg.locator('#bk-errors').inner_text()
    check(all(m in errtxt for m in ['Choose a client.','Choose a service.','Choose a doctor.','Choose a time.']),'AC10 messages: '+errtxt.replace('\n',' | '))
    check(pg.evaluate('document.activeElement.id')=='bk-client','AC10 focus first invalid')
    pg.check('#bk-mode-new'); pg.click('#bk-save'); pg.wait_for_timeout(50)
    errtxt=pg.locator('#bk-errors').inner_text()
    check('Enter first name.' in errtxt and 'Enter a phone number.' in errtxt,'new client msgs')
    pg.fill('#bk-first','Test'); pg.fill('#bk-last','Person'); pg.fill('#bk-phone','415555012'); pg.click('#bk-save'); pg.wait_for_timeout(50)
    check('Enter a valid 10-digit phone number.' in pg.locator('#bk-errors').inner_text(),'AC19 9 digits')
    pg.fill('#bk-phone','(415) 555-0123'); pg.click('#bk-save'); pg.wait_for_timeout(50)
    check('A client with this phone already exists: Jane Ortiz.' in pg.locator('#bk-errors').inner_text(),'AC19 dup')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(50)
    check(not pg.locator('#booking-dialog').evaluate('d=>d.open') and pg.evaluate('document.activeElement.id')=='new-booking','AC27 escape dialog, focus back')
    # rules via API
    R=lambda d: pg.evaluate('d=>clinicDemo.rules.validateBooking(d)', d)
    ex=[a for a in A if a['date']=='2026-12-22' and a['status']=='confirmed' and a['start']>=600][0]
    exname=[c for c in st['data']['clients'] if c['id']==ex['clientId']][0]
    r=R({'clientId':'c002','serviceId':'s2','doctorId':ex['doctorId'],'date':'2026-12-22','start':ex['start']})
    print('   ', r['errors'])
    check(any('is already booked' in e['message'] for e in r['errors']),'AC11 same start conflict')
    r=R({'clientId':'c002','serviceId':'s2','doctorId':'d1','date':'2026-12-22','start':'07:45'}); check(r['errors'][0]['message']=='Outside working hours (8:00 AM–6:00 PM on Tuesday).','AC15 '+str(r['errors']))
    r=R({'clientId':'c002','serviceId':'s3','doctorId':'d1','date':'2026-12-22','start':'17:30'}); check(r['errors'][0]['message']=='Ends after closing time (6:00 PM).','AC15 close')
    r=R({'clientId':'c002','serviceId':'s2','doctorId':'d1','date':'2026-12-26','start':'14:00'}); check('Ends after closing time (2:00 PM).' in r['errors'][0]['message'],'AC16 sat 14:00')
    r=R({'clientId':'c002','serviceId':'s7','doctorId':'d1','date':'2026-12-22','start':'09:00'}); check(any(e['message']=="Dr. Maya Okafor doesn't offer Mole removal." for e in r['errors']),'AC18')
    r=R({'clientId':'c002','serviceId':'s2','doctorId':'d1','date':'2026-12-21','start':'09:00'}); check(any(e['message']=='This time has already passed.' for e in r['errors']),'AC17 passed')
    # AC12 partial overlap synthetic
    r=pg.evaluate('''()=>{const base={doctorId:'d3',date:'2027-01-07',status:'confirmed'};
      const ex={...base,id:'x1',clientId:'c001',start:570,duration:45};
      const ctx={appointments:[ex],clients:clinicDemo.getState().data.clients,today:'2026-12-21',nowMin:600};
      const v=clinicDemo.rules.validateBooking;
      return [v({clientId:'c002',serviceId:'s6',doctorId:'d3',date:'2027-01-07',start:600},ctx).errors.map(e=>e.message),
              v({clientId:'c002',serviceId:'s6',doctorId:'d3',date:'2027-01-07',start:615},ctx).ok,
              v({clientId:'c002',serviceId:'s2',doctorId:'d4',date:'2027-01-07',start:570},ctx).ok]}''')
    check(r[0]==['Dr. Hannah Lindqvist is already booked 9:30–10:15 AM with Jane Ortiz.'] and r[1] and r[2],'AC12/13/14 '+str(r))
    # AC20 move appt via dialog + reminder update
    pend=[x for x in pg.evaluate('clinicDemo.getState()')['data']['reminders'] if x['status']=='pending']
    st3=pg.evaluate('clinicDemo.getState()')
    target=None
    for rr in pend:
        a=[x for x in st3['data']['appointments'] if x['id']==rr['appointmentId']][0]
        if a['date']=='2026-12-22' and a['status']=='confirmed': target=(a,rr);break
    a,rr=target
    pg.click('#appt-'+a['id']); pg.wait_for_timeout(50)
    pg.fill('#bk-date','2026-12-23'); pg.dispatch_event('#bk-date','change')
    opts=pg.eval_on_selector_all('#bk-time option','os=>os.map(o=>[o.value,o.textContent])')
    freeopt=[v for v,tx in opts if v and 'busy' not in tx and 'past' not in tx and 'outside' not in tx][0]
    pg.select_option('#bk-time',freeopt); pg.click('#bk-save'); pg.wait_for_timeout(100)
    st4=pg.evaluate('clinicDemo.getState()')
    a4=[x for x in st4['data']['appointments'] if x['id']==a['id']][0]; r4=[x for x in st4['data']['reminders'] if x['id']==rr['id']][0]
    check(a4['date']=='2026-12-23' and r4['scheduledAt']==('2026-12-22T%02d:%02d'%(int(freeopt)//60,int(freeopt)%60)),'AC20 moved + reminder '+r4['scheduledAt'])
    check('Appointment updated' in pg.locator('#toast-status').inner_text() and pg.locator('#toast-undo').count()==1,'AC20 undo toast')
    pg.click('#toast-undo'); pg.wait_for_timeout(100)
    st5=pg.evaluate('clinicDemo.getState()')
    check(json.dumps(st5['data'])==json.dumps(st3['data']),'AC22 undo button exact restore')
    # AC21 cancel via menu + restore conflict AC23
    pg.fill('#date-jump','2026-12-22'); pg.dispatch_event('#date-jump','change'); pg.wait_for_timeout(50)
    pg.click('#appt-%s-status'%a['id']); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
    a6=[x for x in pg.evaluate('clinicDemo.getState()')['data']['appointments'] if x['id']==a['id']][0]
    check(a6['status']=='cancelled' and pg.locator('#appt-'+a['id']).count()==0,'AC21 cancelled removed from grid')
    check(pg.locator('#cancelled-summary').count()==1,'AC21 cancelled details')
    # book same slot to take it
    pg.evaluate('location.hash="#reminders"'); pg.wait_for_timeout(50)
    check(pg.locator('#rem-'+rr['id']).count()==0,'AC21 pending reminder hidden')
    pg.evaluate('location.hash="#today"'); pg.wait_for_timeout(50)
    pg.click('#new-booking'); pg.fill('#bk-client-filter','ortiz'); pg.wait_for_timeout(30)
    pg.select_option('#bk-service','s2' if 's2' in ['s2'] else 's1'); pg.select_option('#bk-doctor',a['doctorId']); pg.fill('#bk-date','2026-12-22'); pg.dispatch_event('#bk-date','change'); pg.select_option('#bk-time',str(a['start'])); pg.click('#bk-save'); pg.wait_for_timeout(100)
    check(not pg.locator('#booking-dialog').evaluate('d=>d.open'),'AC14 freed slot bookable')
    pg.click('#cancelled-summary'); pg.click('#restore-'+a['id']); pg.wait_for_timeout(50)
    check("Can't change status: " in pg.locator('#toast-alert').inner_text(),'AC23 restore conflict toast: '+pg.locator('#toast-alert').inner_text())
    # AC24 date nav
    pg2=ctx.new_page(); pg2.goto(URL+'?now=2026-12-31T10:00&nostorage=1'); pg2.wait_for_timeout(200); pg2.click('#day-next'); check(pg2.locator('#today-title').inner_text()=='Friday, January 1, 2027','AC24 new year')
    pg2.goto(URL+'?now=2027-03-01T10:00&nostorage=1'); pg2.wait_for_timeout(200); pg2.click('#day-prev'); check(pg2.locator('#today-title').inner_text()=='Sunday, February 28, 2027','AC24 feb')
    check(pg2.locator('#storage-note').inner_text()=="Changes won't be saved in this browser.",'AC37 nostorage note')
    # AC26 shortcuts
    pg2.locator('body').click(position={'x':5,'y':5}); pg2.keyboard.press('2'); pg2.wait_for_timeout(50); check('#clients' in pg2.url,'key 2')
    pg2.keyboard.press('t'); pg2.wait_for_timeout(50); check('#today' in pg2.url and pg2.locator('#day-today').is_disabled(),'key t')
    pg2.keyboard.press(']'); pg2.wait_for_timeout(50); check(pg2.locator('#today-title').inner_text()=='Tuesday, March 2, 2027','key ]')
    pg2.keyboard.press('['); pg2.keyboard.press('['); pg2.wait_for_timeout(50); check(pg2.locator('#today-title').inner_text()=='Sunday, February 28, 2027','key [')
    pg2.keyboard.press('/'); pg2.wait_for_timeout(100); check(pg2.evaluate('document.activeElement.id')=='client-search','key /')
    pg2.keyboard.type('n?1'); pg2.wait_for_timeout(50); check(not pg2.evaluate('!!document.querySelector("dialog[open]")') and '#clients' in pg2.url,'typing ignores shortcuts')
    # AC28/29 search
    def srch(q):
        pg2.fill('#client-search',q); pg2.wait_for_timeout(30); return pg2.locator('#client-count').inner_text(), pg2.locator('.client-row .nm').all_inner_texts()
    c,n=srch('ortiz'); check(any('Ortiz' in x for x in n),'AC28 ortiz '+c)
    c2,n2=srch('ORTIZ'); check(n2==n,'AC28 ORTIZ')
    c,n=srch('zoe'); check(any('Zoë' in x for x in n),'AC28 zoe '+str(n))
    c,n=srch('0123'); check(len(n)>=1,'AC28 digits '+c)
    c,n=srch('   '); check(c=='120 clients','AC28 spaces '+c)
    srch('<img src=x onerror=alert(1)>'); check(pg2.locator('#no-match').inner_text()=='No clients match "<img src=x onerror=alert(1)>"' and pg2.locator('img').count()==0,'AC29 xss literal')
    check(pg2.evaluate('document.activeElement.id')=='client-search','search focus kept')
    pg2.click('#clear-search'); pg2.wait_for_timeout(30)
    pg2.goto(URL+'?now=2027-03-01T10:00&nostorage=1#clients/c999'); pg2.wait_for_timeout(150); check('Client not found' in pg2.locator('#view').inner_text(),'AC30 not found')
    # AC30 totals
    pg2.goto(URL+'?now=2027-03-01T10:00&nostorage=1#clients/c001'); pg2.wait_for_timeout(150)
    s2=pg2.evaluate('clinicDemo.getState()'); mine=[x for x in s2['data']['appointments'] if x['clientId']=='c001']
    dn=[x for x in mine if x['status']=='done']; spend=sum(x['price'] for x in dn)
    tiles=pg2.locator('.tile dd').all_inner_texts()
    check(tiles[0].startswith(str(len(dn))) and ('$%s'%format(spend,',')) in tiles[4],'AC30 totals '+str(tiles)+' '+str(len(dn))+' '+str(spend))
    # AC31 reminders send
    pg2.goto(URL+'?now=2026-12-21T10:42&nostorage=1#reminders'); pg2.wait_for_timeout(150)
    cnt=pg2.locator('#rem-tab-pending .n').inner_text(); rows=pg2.locator('.rem-list>li').count()
    check(int(cnt)==min(rows,50) or rows==50,'AC31 counts')
    btn=pg2.locator('[data-action=rem-send]').first; bid=btn.get_attribute('id'); rid=btn.get_attribute('data-id')
    btn.click(); pg2.wait_for_timeout(100)
    check(pg2.locator('#'+bid).inner_text()=='Sending…' and pg2.locator('#'+bid).is_disabled(),'AC31 sending state')
    pg2.wait_for_timeout(800)
    r=[x for x in pg2.evaluate('clinicDemo.getState()')['data']['reminders'] if x['id']==rid][0]
    check(r['status'] in ('sent','failed') and (r['sentAt'] or r['attemptedAt']).startswith('2026-12-21T10:4'),'AC31 sent '+str(r))
    print('   toast:', pg2.locator('.toasts').all_inner_texts(), 'focus:', pg2.evaluate('document.activeElement.id'))
    pg2.click('#rem-tab-failed'); pg2.wait_for_timeout(50)
    # find invalid phone failed
    bad=[x for x in pg2.locator('.rem-list>li').all() if '555-01\n' in x.inner_text()+'\n' or x.inner_text().count('555-01 ')]
    lis=pg2.locator('.rem-list>li'); found=None
    for i in range(lis.count()):
        if 'Invalid phone number' in lis.nth(i).inner_text(): found=lis.nth(i);break
    if found:
        found.locator('button').click(); pg2.wait_for_timeout(900)
        check('Sending failed: Invalid phone number' in pg2.locator('#toast-alert').inner_text(),'AC31 retry fails invalid')
    else: check(False,'AC31 no invalid failed row found')
    # AC32 stats
    pg2.evaluate('location.hash="#stats"'); pg2.wait_for_timeout(100)
    s3=pg2.evaluate('clinicDemo.getState()')
    wk=[x for x in s3['data']['appointments'] if '2026-12-21'<=x['date']<='2026-12-27']
    bookings=sum(x['status']!='cancelled' for x in wk); dn=sum(x['status']=='done' for x in wk); ns=sum(x['status']=='no_show' for x in wk)
    rev=sum(x['price'] for x in wk if x['status']=='done'); proj=sum(x['price'] for x in wk if x['status'] in('done','checked_in','confirmed'))
    k=pg2.locator('.kpi dd').all_inner_texts()
    check(k[0].startswith(str(bookings)) and ('$%s'%format(rev,',')) in k[3] and ('$%s'%format(proj,',')) in k[3],'AC32 '+str(k))
    check(pg2.locator('#kpi-revenue').evaluate('e=>e.textContent')==('Done $%s · Projected $%s'%(format(rev,','),format(proj,','))),'revenue textContent')
    pg2.click('#week-last'); pg2.wait_for_timeout(50); check(pg2.locator('#week-range').inner_text()=='Dec 14 – Dec 20, 2026','AC32 last week range')
    check(pg2.locator('.chart .bar.hi').count()>=1,'AC33 highlight')
    print('errors', errs)
    check(not errs,'no console errors in flows')
    b.close()
finish(fails)
