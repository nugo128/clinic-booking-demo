"""Regression checks for the app-style layout: keyboard guards, restore at a new time, tab sync, phone navigation and visual details."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from config import BASE_URL, finish
from playwright.sync_api import sync_playwright

URL = BASE_URL
Q = '?now=2026-12-21T10:42&nostorage=1'
TODAY = '2026-12-21'
fails = []


def check(c, m):
    print(('PASS ' if c else 'FAIL ') + m)
    if not c:
        fails.append(m)


def st(pg):
    return pg.evaluate('clinicDemo.getState()')


def appts(pg, **kw):
    return [a for a in st(pg)['data']['appointments'] if all(a.get(k) == v for k, v in kw.items())]


def goto_date(pg, d):
    pg.fill('#date-jump', d); pg.dispatch_event('#date-jump', 'change'); pg.wait_for_timeout(80)


with sync_playwright() as p:
    b = p.chromium.launch()
    errs = []

    def page(w=1240, h=900, qs=Q, ctx=None, **kw):
        c = ctx or b.new_context(viewport={'width': w, 'height': h}, **kw)
        pg = c.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto(URL + qs); pg.wait_for_timeout(350)
        return pg

    pg = page()

    # ---- Enter pressed twice on "Check in" (any gap up to 800 ms) only checks in
    for gap in (0, 150, 400, 800):
        conf = [a for a in sorted(appts(pg, date=TODAY, status='confirmed'), key=lambda a: a['start'])][0]
        pg.focus('#appt-%s-action' % conf['id'])
        pg.keyboard.press('Enter'); pg.wait_for_timeout(gap); pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
        check(appts(pg, id=conf['id'])[0]['status'] == 'checked_in', 'Enter twice (%d ms apart) only checks in' % gap)
    conf = sorted(appts(pg, date=TODAY, status='confirmed'), key=lambda a: a['start'])[0]
    pg.focus('#appt-%s-action' % conf['id']); pg.keyboard.press('Space'); pg.keyboard.press('Space'); pg.wait_for_timeout(150)
    check(appts(pg, id=conf['id'])[0]['status'] == 'checked_in', 'Space twice only checks in')
    pg.wait_for_timeout(1100)
    pg.focus('#appt-%s-action' % conf['id']); pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
    check(appts(pg, id=conf['id'])[0]['status'] == 'done', 'a deliberate Done after the guard window still works')

    conf = sorted(appts(pg, date=TODAY, status='confirmed'), key=lambda a: a['start'])[0]
    pg.click('#appt-%s-action' % conf['id']); pg.wait_for_timeout(600); pg.click('#appt-%s-action' % conf['id']); pg.wait_for_timeout(150)
    check(appts(pg, id=conf['id'])[0]['status'] == 'done', 'deliberate mouse Check in → Done (two separate clicks) still works')

    # ---- a 30-min checked-in block keeps its time and shows the arrival
    ci30 = [a for a in appts(pg, date=TODAY, status='checked_in') if a['duration'] == 30][0]
    body = pg.locator('#appt-' + ci30['id'])
    t = body.locator('.appt-time').inner_text().replace('\n', ' ')
    arr = body.locator('.appt-arrived')
    full = pg.evaluate("e => e.scrollWidth <= e.clientWidth", arr.element_handle())
    check(':' in t and body.locator('.name-inline').is_visible() and arr.is_visible() and arr.inner_text().startswith('Arrived') and full,
          '30-min checked-in block: "%s" / "%s" (not truncated)' % (t, arr.inner_text()))

    # ---- Restore uses the time chosen in the dialog
    pg2 = page()
    fut = [a for a in sorted(appts(pg2, date='2026-12-22', status='confirmed'), key=lambda a: a['start']) if a['duration'] > 15][0]
    goto_date(pg2, '2026-12-22')
    pg2.click('#appt-' + fut['id']); pg2.wait_for_timeout(200); pg2.click('#bk-cancel-appt'); pg2.wait_for_timeout(200)
    pg2.click('#new-booking'); pg2.wait_for_timeout(200)
    pg2.fill('#bk-client-filter', 'ortiz'); pg2.select_option('#bk-service', fut['serviceId']); pg2.select_option('#bk-doctor', fut['doctorId'])
    pg2.fill('#bk-date', '2026-12-22'); pg2.dispatch_event('#bk-date', 'change'); pg2.select_option('#bk-time', str(fut['start']))
    pg2.click('#bk-save'); pg2.wait_for_timeout(200)
    pg2.click('#cancelled-summary'); pg2.click('#open-' + fut['id']); pg2.wait_for_timeout(250)
    opts = pg2.eval_on_selector_all('#bk-time option', 'os=>os.map(o=>[o.value,o.textContent])')
    free = [v for v, tx in opts if v and '—' not in tx][-1]
    pg2.select_option('#bk-time', free); pg2.click('#bk-restore'); pg2.wait_for_timeout(250)
    a = appts(pg2, id=fut['id'])[0]
    check(a['status'] == 'confirmed' and a['start'] == int(free) and not pg2.evaluate("document.getElementById('booking-dialog').open"),
          'Restore at a changed free time restores there (%s → %s)' % (fut['start'], a['start']))
    rem = [r for r in st(pg2)['data']['reminders'] if r['appointmentId'] == fut['id'] and r['status'] == 'pending']
    check(len(rem) == 1 and rem[0]['scheduledAt'].endswith('%02d:%02d' % (int(free) // 60, int(free) % 60)), 'its pending reminder follows the new time')
    pg2.keyboard.press('Control+z'); pg2.wait_for_timeout(150)
    check(appts(pg2, id=fut['id'])[0]['status'] == 'cancelled' and appts(pg2, id=fut['id'])[0]['start'] == fut['start'], 'one undo reverts restore + move together')
    pg2.click('#cancelled-summary') if pg2.locator('#cancelled-details[open]').count() == 0 else None
    pg2.click('#open-' + fut['id']); pg2.wait_for_timeout(250); pg2.click('#bk-restore'); pg2.wait_for_timeout(200)
    check('already booked' in pg2.locator('#bk-errors').inner_text(), 'unchanged taken time still reports the conflict inline')
    pg2.keyboard.press('Escape'); pg2.context.close()

    # ---- an out-of-range date in "Go to date" snaps back on blur
    pg.focus('#date-jump'); pg.keyboard.type('01011999'); pg.keyboard.press('Tab'); pg.wait_for_timeout(100)
    check(pg.locator('#date-jump').input_value() == st(pg)['ui']['viewDate'], 'date box matches the shown day after an invalid date')

    # ---- dialog date max
    pg.click('#new-booking'); pg.wait_for_timeout(150)
    check(pg.get_attribute('#bk-date', 'max') == '2027-12-21', 'booking date input max is 12 months ahead')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(80)

    # ---- after closing, New booking defaults to the next day
    for qs, expect in (('?now=2026-12-21T18:30&nostorage=1', '2026-12-22'), ('?now=2026-12-26T13:50&nostorage=1', '2026-12-27'), ('?now=2026-12-21T17:40&nostorage=1', '2026-12-21')):
        p9 = page(qs=qs)
        p9.click('#new-booking'); p9.wait_for_timeout(150)
        check(p9.locator('#bk-date').input_value() == expect, '%s → default date %s' % (qs.split('&')[0][5:], expect))
        p9.context.close()

    # ---- a booking made in another tab is adopted, not overwritten
    ctx = b.new_context(viewport={'width': 1240, 'height': 900})
    ta = page(qs='?now=2026-12-21T10:42', ctx=ctx); tb = page(qs='?now=2026-12-21T10:42', ctx=ctx)
    ta.evaluate("localStorage.removeItem('clinic-demo:v1')"); ta.reload(); ta.wait_for_timeout(300); tb.reload(); tb.wait_for_timeout(300)
    x = sorted(appts(ta, date=TODAY, status='confirmed'), key=lambda a: a['start'])[0]
    ta.click('#appt-%s-action' % x['id']); ta.wait_for_timeout(300)
    check([a for a in st(tb)['data']['appointments'] if a['id'] == x['id']][0]['status'] == 'checked_in' and 'another tab' in tb.locator('#toast-status').inner_text(),
          'the other tab picks up the change and says so')
    y = [a for a in sorted(appts(tb, date=TODAY, status='confirmed'), key=lambda a: a['start']) if a['id'] != x['id']][0]
    tb.click('#appt-%s-action' % y['id']); tb.wait_for_timeout(300)
    ta.reload(); ta.wait_for_timeout(300)
    both = {a['id']: a['status'] for a in st(ta)['data']['appointments'] if a['id'] in (x['id'], y['id'])}
    check(both == {x['id']: 'checked_in', y['id']: 'checked_in'}, 'neither tab loses the other\'s change after reload')
    ctx.close()

    # ---- "Earlier today" summary never splits words at 320px
    p12 = page(w=320, h=700)
    lines = p12.evaluate("""() => { const s = document.getElementById('earlier-summary'); return [...s.querySelectorAll('.earlier-part')].map(e => e.getClientRects().length); }""")
    check(lines and all(n == 1 for n in lines), 'each part of the Earlier today summary stays on one line (%s)' % lines)
    p12.context.close()

    # ---- / / on phone
    for w in (360, 700):
        pp = page(w=w, h=800, qs=Q + '#clients')
        pp.evaluate("document.getElementById('client-c001').scrollIntoView()"); pp.wait_for_timeout(100)
        listY = pp.evaluate('scrollY')
        pp.click('#client-c001'); pp.wait_for_timeout(250)
        check(pp.evaluate('scrollY') == 0 and pp.locator('#client-name').is_visible(), '%dpx: client detail opens at the top' % w)
        pp.click('#back-to-clients'); pp.wait_for_timeout(250)
        check(abs(pp.evaluate('scrollY') - listY) <= 2 and listY > 300, '%dpx: back to the list restores its place (%d)' % (w, listY))
        pp.context.close()
    p4 = page(w=360, h=780)
    p4.click('#new-booking'); p4.wait_for_timeout(200); p4.check('#bk-mode-new')
    p4.fill('#bk-first', 'Ana'); p4.fill('#bk-last', 'X' * 60); p4.fill('#bk-phone', '4155550177')
    p4.select_option('#bk-service', 's2'); p4.select_option('#bk-doctor', 'd1'); p4.fill('#bk-date', '2026-12-22'); p4.dispatch_event('#bk-date', 'change'); p4.select_option('#bk-time', '600')
    p4.click('#bk-save'); p4.wait_for_timeout(250)
    for r in ('#reminders', '#clients', '#today', '#stats'):
        p4.evaluate('location.hash="%s"' % r); p4.wait_for_timeout(150)
        check(p4.evaluate('document.documentElement.scrollWidth') == 360, '360px %s with a 60-char name: no sideways scroll' % r)
    p4.context.close()

    # ---- Visual details
    goto_date(pg, TODAY)
    conf = [a for a in sorted(appts(pg, date=TODAY, status='confirmed'), key=lambda a: a['start']) if a['duration'] >= 30][0]
    caret = pg.locator('#appt-%s-status .caret' % conf['id'])
    check(caret.is_visible(), 'block status trigger shows a dropdown caret')
    hatch = pg.evaluate("getComputedStyle(document.querySelector('.slot.past')).backgroundImage")
    check('repeating-linear-gradient' in hatch, 'past slots are hatched')
    tag = pg.locator('.appt .next-tag').first
    fs = float(pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.appt .next-tag')).fontSize)"))
    check(tag.inner_text() == 'Next' and fs >= 11 and pg.evaluate("getComputedStyle(document.querySelector('.next-tag')).textTransform") == 'none', 'Next tag is sentence case at %.1fpx' % fs)
    bg = pg.evaluate("[...document.querySelectorAll('.appt.up-next .appt-action')].map(b => getComputedStyle(b).backgroundColor)")
    other = pg.evaluate("getComputedStyle(document.querySelector('.appt.has-action:not(.up-next) .appt-action')).backgroundColor")
    check(bg and all(c == bg[0] for c in bg) and bg[0] != other, 'up-next action is the filled one (%s vs %s)' % (bg[0] if bg else None, other))
    check('Sample data — demo only' == pg.locator('.brand-sub').inner_text(), 'P defect: sidebar sub-line shortened (still says Sample data — demo only)')
    pg.evaluate('location.hash="#stats"'); pg.wait_for_timeout(200)
    check(pg.locator('.kpi .kpi-chip').count() == 4, 'every KPI has an icon chip')
    labels = pg.evaluate("[...document.querySelectorAll('#chart-hours svg text:not(.val)')].map(t => t.textContent)")
    check(labels[:3] == ['8a', '9a', '10a'] and '12p' in labels, 'busiest-hours axis reads 8a … 5p at 1240 (%s)' % labels[:4])
    pg.evaluate('location.hash="#clients"'); pg.wait_for_timeout(200)
    check(pg.locator('.client-row .cl-av').count() == 120, 'client avatars in the list')
    pg.click('#client-c001'); pg.wait_for_timeout(200)
    check(pg.locator('.detail-head .cl-av-lg').inner_text() == 'JO', 'large avatar in the client detail')
    pg.evaluate('location.hash="#clients"'); pg.wait_for_timeout(150)
    pg.fill('#client-search', 'zzzz'); pg.wait_for_timeout(100)
    check(pg.locator('#book-new-client').is_hidden() and pg.locator('#clear-search').is_visible(), 'one empty state while a search finds nothing')
    pg.fill('#client-search', ''); pg.wait_for_timeout(100)
    check(pg.locator('#book-new-client').is_visible(), 'the pane CTA returns with results')
    for w in (375, 360):
        pm = page(w=w, h=780)
        check(pm.locator('.brand-mark').is_visible(), 'logo visible at %dpx' % w)
        pm.context.close()

    check(not errs, 'no console errors (%s)' % errs[:3])
    b.close()
finish(fails)
