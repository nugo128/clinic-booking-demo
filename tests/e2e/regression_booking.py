"""Regression checks for booking rules in the UI, dialogs, focus, reminders, phone layout and robustness."""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from config import BASE_URL, finish
from playwright.sync_api import sync_playwright

URL = BASE_URL
Q = '?now=2026-12-21T10:42&nostorage=1'
fails = []


def check(c, m):
    print(('PASS ' if c else 'FAIL ') + m)
    if not c:
        fails.append(m)


def state(pg):
    return pg.evaluate('clinicDemo.getState()')


def appts(pg, **kw):
    return [a for a in state(pg)['data']['appointments'] if all(a.get(k) == v for k, v in kw.items())]


def goto_date(pg, d):
    pg.fill('#date-jump', d)
    pg.dispatch_event('#date-jump', 'change')
    pg.wait_for_timeout(80)


with sync_playwright() as p:
    b = p.chromium.launch()
    errs = []

    def page(w=1240, h=900, qs=Q, **kw):
        ctx = b.new_context(viewport={'width': w, 'height': h}, **kw)
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto(URL + qs)
        pg.wait_for_timeout(350)
        return pg

    pg = page()
    today = '2026-12-21'

    # ---- locked fields and Cancel only for Confirmed
    done = appts(pg, date=today, status='done')[0]
    pg.click('#appt-' + done['id']); pg.wait_for_timeout(200)
    locked = pg.evaluate("['bk-doctor','bk-date','bk-time'].map(id => document.getElementById(id).disabled)")
    check(locked == [True, True, True] and pg.locator('#bk-move-hint').is_visible(), 'done visit: doctor/date/time read-only with hint')
    check('Only confirmed appointments can be moved. Change the status to Confirmed first.' == pg.locator('#bk-move-hint').inner_text(), 'hint text')
    check(pg.locator('#bk-cancel-appt').is_hidden(), 'no Cancel appointment for a Done visit')
    pg.fill('#bk-notes', 'Notes only'); pg.click('#bk-save'); pg.wait_for_timeout(150)
    a = appts(pg, id=done['id'])[0]
    check(a['notes'] == 'Notes only' and a['date'] == today and a['status'] == 'done', 'notes-only edit of a Done visit saves')
    conf = appts(pg, date='2026-12-22', status='confirmed')[0]
    goto_date(pg, '2026-12-22')
    pg.click('#appt-' + conf['id']); pg.wait_for_timeout(200)
    check(not pg.evaluate("document.getElementById('bk-date').disabled") and pg.locator('#bk-move-hint').is_hidden() and pg.locator('#bk-cancel-appt').is_visible(),
          'Confirmed visit: movable, Cancel shown')

    # ---- typing in the client filter while editing doesn't reassign the client
    before = pg.locator('#bk-client-picked').inner_text()
    pg.fill('#bk-client-filter', 'zo'); pg.wait_for_timeout(50)
    check(pg.locator('#bk-client-picked').inner_text() == before, 'edit: filter narrowing to one match keeps the client (' + before + ')')

    # ---- one Escape closes the dialog even with text in Find client
    pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
    check(not pg.evaluate("document.getElementById('booking-dialog').open"), 'single Escape closes the dialog with filter text')

    # ---- Restore conflict is reported inside the open dialog
    pg.click('#appt-%s-status' % conf['id']); pg.wait_for_timeout(100)
    pg.locator('#status-menu [data-to=cancelled]').click(); pg.wait_for_timeout(150)
    pg.click('#new-booking'); pg.wait_for_timeout(200)
    pg.fill('#bk-client-filter', 'ortiz'); pg.wait_for_timeout(30)
    svc = conf['serviceId']
    pg.select_option('#bk-service', svc); pg.select_option('#bk-doctor', conf['doctorId'])
    pg.fill('#bk-date', '2026-12-22'); pg.dispatch_event('#bk-date', 'change'); pg.select_option('#bk-time', str(conf['start']))
    pg.click('#bk-save'); pg.wait_for_timeout(200)
    pg.click('#cancelled-summary'); pg.click('#open-' + conf['id']); pg.wait_for_timeout(250)
    pg.click('#bk-restore'); pg.wait_for_timeout(200)
    box = pg.locator('#bk-errors')
    check(box.is_visible() and 'already booked' in box.inner_text() and pg.evaluate("document.getElementById('booking-dialog').open"),
          'restore conflict shown inline in the dialog: ' + box.inner_text().replace('\n', ' | '))
    check(pg.evaluate("document.activeElement.id") == 'bk-errors', 'focus moves to the in-dialog error')
    check(appts(pg, id=conf['id'])[0]['status'] == 'cancelled', 'appointment stays Cancelled')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
    # toast regions follow an open dialog and come back afterwards
    pg.click('#appt-' + appts(pg, date='2026-12-22', status='confirmed')[0]['id']); pg.wait_for_timeout(200)
    pg.evaluate("document.getElementById('bk-notes').value='x'")
    pg.click('#bk-save'); pg.wait_for_timeout(200)
    check(pg.evaluate("document.getElementById('toast-status').parentElement === document.body") and 'Appointment updated' in pg.locator('#toast-status').inner_text(),
          'toast regions back in <body> after the dialog closes')

    # ---- double clicks
    goto_date(pg, today)
    c1 = sorted(appts(pg, date=today, status='confirmed'), key=lambda x: x['start'])[0]
    pg.dblclick('#appt-%s-action' % c1['id']); pg.wait_for_timeout(250)
    check(appts(pg, id=c1['id'])[0]['status'] == 'checked_in', 'double-click on Check in only checks in')
    c2 = [x for x in sorted(appts(pg, date=today, status='confirmed'), key=lambda x: x['start']) if x['id'] != c1['id'] and x['duration'] > 15][0]
    pg.click('#appt-%s-status' % c2['id']); pg.wait_for_timeout(120)
    pg.locator('#status-menu [data-to=cancelled]').dblclick(); pg.wait_for_timeout(250)
    check(appts(pg, id=c2['id'])[0]['status'] == 'cancelled' and not pg.evaluate("document.getElementById('booking-dialog').open"),
          'double-click on a menu item does not open another dialog')

    # ---- arrival time visible on 30-min (and 45-min) blocks
    for dur in (30, 45):
        cands = [x for x in sorted(appts(pg, date=today, status='confirmed'), key=lambda x: x['start']) if x['duration'] == dur]
        if not cands:
            check(False, 'no %d-min confirmed block to test' % dur); continue
        x = cands[0]
        pg.click('#appt-%s-action' % x['id']); pg.wait_for_timeout(200)
        arr = pg.locator('#appt-%s .appt-arrived' % x['id']).filter(visible=True)
        check(arr.count() == 1 and arr.inner_text() == 'Arrived 10:42 AM', '%d-min block shows "Arrived 10:42 AM"' % dur)

    # ---- Undo from the toast keeps keyboard focus in the page
    x = [y for y in sorted(appts(pg, date=today, status='confirmed'), key=lambda y: y['start'])][0]
    pg.focus('#appt-%s-action' % x['id']); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    pg.focus('#toast-undo'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    fid = pg.evaluate('document.activeElement.id')
    check(appts(pg, id=x['id'])[0]['status'] == 'confirmed' and fid == 'appt-%s-action' % x['id'], 'undo via toast returns focus to the control (' + fid + ')')

    # ---- now label inside the gutter; hidden outside opening hours
    lb = pg.locator('#now-label').bounding_box(); gut = pg.locator('.time-col').bounding_box()
    check(lb['x'] >= gut['x'] and lb['x'] + lb['width'] <= gut['x'] + gut['width'], 'now label fits the time gutter (%.0f..%.0f within %.0f..%.0f)' % (lb['x'], lb['x'] + lb['width'], gut['x'], gut['x'] + gut['width']))
    check('Current time 10:42 AM' in pg.locator('#now-label').text_content(), 'full time kept for screen readers')

    # ---- half-hour label contrast (no opacity)
    op = pg.evaluate("getComputedStyle(document.querySelector('.time-label.half')).opacity")
    check(op == '1', 'half-hour labels drawn at full opacity (muted colour, 6.6:1)')

    # ---- overdue wording; a moved visit whose reminder was sent gets a new one
    sent_tomorrow = None
    st = state(pg)
    for r in st['data']['reminders']:
        a = [y for y in st['data']['appointments'] if y['id'] == r['appointmentId']][0]
        if r['status'] == 'sent' and a['date'] == '2026-12-22' and a['status'] == 'confirmed':
            sent_tomorrow = (a, r); break
    a, r = sent_tomorrow
    old_text = r.get('text')
    goto_date(pg, '2026-12-22')
    pg.click('#appt-' + a['id']); pg.wait_for_timeout(200)
    pg.fill('#bk-date', '2026-12-24'); pg.dispatch_event('#bk-date', 'change')
    opts = pg.eval_on_selector_all('#bk-time option', 'os=>os.map(o=>[o.value,o.textContent])')
    free = [v for v, t in opts if v and '—' not in t][0]
    pg.select_option('#bk-time', free); pg.click('#bk-save'); pg.wait_for_timeout(200)
    st = state(pg)
    mine = [y for y in st['data']['reminders'] if y['appointmentId'] == a['id']]
    check(any(y['status'] == 'pending' for y in mine) and [y for y in mine if y['id'] == r['id']][0].get('text') == old_text and old_text,
          'moved visit gets a new pending reminder; the sent one keeps its original text')
    pg.evaluate('location.hash="#reminders"'); pg.wait_for_timeout(150)
    new_pending = [y for y in mine if y['status'] == 'pending'][0]
    check('Scheduled Dec 23' in pg.locator('#rem-' + new_pending['id']).inner_text(), 'new reminder scheduled 24 h before the new time')
    overdue = [y for y in st['data']['reminders'] if y['status'] == 'pending' and y['scheduledAt'] <= '2026-12-21T10:42']
    if overdue:
        check('Due since' in pg.locator('#rem-' + overdue[0]['id']).inner_text(), 'overdue pending reminder says "Due since …"')
    else:
        pg.evaluate('location.hash="#today"'); pg.wait_for_timeout(100)
        pg.click('#new-booking'); pg.wait_for_timeout(200)
        pg.fill('#bk-client-filter', 'ortiz'); pg.select_option('#bk-service', 's2'); pg.select_option('#bk-doctor', 'd1')
        pg.fill('#bk-date', '2026-12-22'); pg.dispatch_event('#bk-date', 'change')
        opts = pg.eval_on_selector_all('#bk-time option', 'os=>os.map(o=>[o.value,o.textContent])')
        early = [v for v, t in opts if v and '—' not in t and int(v) < 640][0]
        pg.select_option('#bk-time', early); pg.click('#bk-save'); pg.wait_for_timeout(200)
        pg.evaluate('location.hash="#reminders"'); pg.wait_for_timeout(150)
        check('Due since Dec 21, 10:42 AM' in pg.locator('.rem-list').inner_text(), 'a booking < 24 h ahead shows "Due since …"')
    check('nothing is sent by itself' in pg.locator('#view').inner_text(), 'reminders copy no longer claims automatic sending')

    # ---- failed reminder of a cancelled visit has no Retry
    st = state(pg)
    fr = None
    for r in st['data']['reminders']:
        a = [y for y in st['data']['appointments'] if y['id'] == r['appointmentId']][0]
        if r['status'] == 'failed' and a['status'] == 'confirmed' and (a['date'], a['start']) > ('2026-12-21', 642):
            fr = (a, r); break
    if fr:
        a, r = fr
        pg.evaluate('location.hash="#today"'); pg.wait_for_timeout(100); goto_date(pg, a['date'])
        pg.click('#appt-' + a['id']); pg.wait_for_timeout(200)
        pg.click('#bk-cancel-appt'); pg.wait_for_timeout(200)
        pg.evaluate('location.hash="#reminders"'); pg.wait_for_timeout(100); pg.click('#rem-tab-failed'); pg.wait_for_timeout(100)
        row = pg.locator('#rem-' + r['id'])
        check(row.count() == 1 and pg.locator('#rem-%s-send' % r['id']).count() == 0 and 'Visit cancelled' in row.inner_text(), 'no Retry for a cancelled visit')
    else:
        check(False, 'no failed reminder with a future confirmed visit in sample data')

    # ---- reset during "Sending…" leaves fresh data untouched
    pg.click('#reset-btn'); pg.wait_for_timeout(100); pg.click('#cf-reset'); pg.wait_for_timeout(200)
    pg.click('#rem-tab-pending'); pg.wait_for_timeout(80)
    btn = pg.locator('[data-action=rem-send]').first; rid = btn.get_attribute('data-id')
    btn.click(); pg.wait_for_timeout(100)
    pg.click('#reset-btn'); pg.wait_for_timeout(100); pg.click('#cf-reset'); pg.wait_for_timeout(1000)
    r = [y for y in state(pg)['data']['reminders'] if y['id'] == rid][0]
    check(r['status'] == 'pending' and 'Demo data reset' in pg.locator('#toast-status').inner_text(), 'reset cancels an in-flight send')
    btn = pg.locator('[data-action=rem-send]').first; rid = btn.get_attribute('data-id')
    btn.click(); pg.wait_for_timeout(100)
    pg.evaluate('location.hash="#today"'); pg.wait_for_timeout(100)
    x = sorted(appts(pg, date=today, status='confirmed'), key=lambda y: y['start'])[0]
    pg.click('#appt-%s-action' % x['id']); pg.wait_for_timeout(100)
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(1000)
    r = [y for y in state(pg)['data']['reminders'] if y['id'] == rid][0]
    check(r['status'] == 'pending', 'undo during "Sending…" cancels the send')

    # ---- typing in client search keeps the same input and live-region nodes
    pg.evaluate('location.hash="#clients"'); pg.wait_for_timeout(150)
    pg.evaluate("document.getElementById('client-search').__mark = 1; document.getElementById('client-count').__mark = 1")
    pg.click('#client-search'); pg.keyboard.type('ortiz'); pg.wait_for_timeout(100)
    same = pg.evaluate("document.getElementById('client-search').__mark === 1 && document.getElementById('client-count').__mark === 1")
    check(same and pg.locator('#client-count').inner_text() == '1 match' and pg.locator('.client-row').count() == 1, 'search re-filters in place (same input + live region)')
    pg.fill('#client-search', '<b>zz'); pg.wait_for_timeout(80)
    check(pg.locator('#no-match').inner_text() == 'No clients match "<b>zz"' and pg.locator('#client-results b').count() == 0, 'empty state still renders the query as text')

    # ---- name length
    pg.locator('body').click(position={'x': 5, 'y': 5}); pg.keyboard.press('n'); pg.wait_for_timeout(200); pg.check('#bk-mode-new')
    check(pg.get_attribute('#bk-first', 'maxlength') == '60' and pg.get_attribute('#bk-last', 'maxlength') == '60', 'name inputs limited to 60 characters')
    pg.keyboard.press('Escape')

    # ---- parsable but broken stored data is regenerated without errors
    pg2 = page(qs='?now=2026-12-21T10:42')
    pg2.evaluate("""() => { const r = JSON.parse(localStorage.getItem('clinic-demo:v1')); r.data.appointments[0].serviceId = 's99'; r.data.appointments.push(null);
                     localStorage.setItem('clinic-demo:v1', JSON.stringify(r)); }""")
    pg2.reload(); pg2.wait_for_timeout(350)
    check(pg2.locator('.grid-head').count() == 1 and pg2.evaluate("clinicDemo.getState().data.appointments.every(a => a && a.serviceId !== 's99')"), 'broken records → fresh data, view renders')
    pg2.context.close()

    # ---- bad query strings
    for qs in ('?x=%', '?now=%E0%A4%A', '?now=2026-12-21T25:00&nostorage=1'):
        pg3 = page(qs=qs)
        ok = pg3.locator('#today-title').count() == 1
        if '25:00' in qs:
            ok = ok and pg3.evaluate('clinicDemo.getState().today') != '2026-12-22'
        check(ok, 'app boots and ignores ' + qs)
        pg3.context.close()
    pg4 = page(qs='?now=2026-12-21T06:30&nostorage=1')
    check(pg4.locator('#now-line').count() == 0, 'no now-line before opening time')
    pg4.context.close()

    # ---- the minute tick doesn't rebuild the view while the date field has focus
    ctx = b.new_context(viewport={'width': 1240, 'height': 900})
    pg5 = ctx.new_page()
    pg5.clock.install()
    pg5.goto(URL + Q); pg5.wait_for_timeout(300)
    pg5.focus('#date-jump')
    pg5.evaluate("document.getElementById('date-jump').__mark = 1")
    pg5.clock.run_for(61000)
    check(pg5.evaluate("document.getElementById('date-jump').__mark === 1 && document.activeElement.id === 'date-jump'"), 'tick keeps the focused date field')
    check(pg5.locator('#now-label').text_content().endswith('10:43 AM'), 'now-line still advances (10:43)')
    ctx.close()

    # ---- phone: no sideways scroll, 44px targets, focus after navigation
    for w in (360, 320):
        pg6 = page(w=w, h=780, qs=Q + '#clients/c001')
        sw = pg6.evaluate('document.documentElement.scrollWidth')
        over = pg6.evaluate("[...document.querySelectorAll('.up-row')].some(r => r.getBoundingClientRect().right > innerWidth + 0.5 || [...r.children].some(c => c.getBoundingClientRect().right > r.getBoundingClientRect().right + 0.5))")
        check(sw == w and not over, '#clients/c001 at %dpx: no sideways scroll, nothing clipped (scrollWidth %d)' % (w, sw))
        pg6.context.close()
    pg7 = page(w=360, h=780)
    pg7.click('#cancelled-summary'); pg7.wait_for_timeout(80)
    hs = pg7.evaluate("[...document.querySelectorAll('.cx-actions .btn')].map(b => b.getBoundingClientRect().height)")
    check(hs and min(hs) >= 43.5, 'Restore/Open are >= 44px (%s)' % hs)
    pg7.locator('.agenda .appt-action').first.click(); pg7.wait_for_timeout(150)
    ths = pg7.evaluate("[...document.querySelectorAll('.toast button')].map(b => [b.getBoundingClientRect().width, b.getBoundingClientRect().height])")
    check(ths and all(wd >= 43.5 and ht >= 43.5 for wd, ht in ths), 'toast buttons >= 44px (%s)' % ths)
    pg7.evaluate('location.hash="#reminders"'); pg7.wait_for_timeout(150)
    rh = pg7.evaluate("[...document.querySelectorAll('[data-action=rem-send]')].slice(0,3).map(b => b.getBoundingClientRect().height)")
    check(rh and min(rh) >= 43.5, 'Send now >= 44px (%s)' % rh)
    pg7.evaluate('location.hash="#clients"'); pg7.wait_for_timeout(150)
    pg7.focus('#client-c001'); pg7.keyboard.press('Enter'); pg7.wait_for_timeout(200)
    check(pg7.evaluate('document.activeElement.id') == 'client-name', 'opening a client on phone focuses its heading')
    pg7.focus('#back-to-clients'); pg7.keyboard.press('Enter'); pg7.wait_for_timeout(200)
    check(pg7.evaluate('document.activeElement.id') == 'clients-title', 'Back to clients focuses the list heading')
    pg7.context.close()

    check(not errs, 'no console errors (%s)' % errs[:3])
    b.close()
finish(fails)
