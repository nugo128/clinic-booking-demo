import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from config import BASE_URL, SHOTS_DIR, finish
import sys, json
from playwright.sync_api import sync_playwright
URL=BASE_URL
OUT=os.path.join(SHOTS_DIR, '')
os.makedirs(OUT, exist_ok=True)
cases = sys.argv[1:] or ['all']
errs_total = []
with sync_playwright() as p:
    b = p.chromium.launch()
    def page(w, hgt=900, qs='', scheme='light', name=None, route='', full=False, actions=None):
        ctx = b.new_context(viewport={'width':w,'height':hgt}, color_scheme=scheme)
        pg = ctx.new_page()
        errs=[]
        pg.on('console', lambda m: errs.append(m.type+': '+m.text) if m.type in ('error','warning') else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERROR: '+str(e)))
        pg.goto(URL+qs+route); pg.wait_for_timeout(600)
        if actions: actions(pg)
        sw = pg.evaluate('document.documentElement.scrollWidth')
        if name: pg.screenshot(path=OUT+name, full_page=full)
        print(f'{name or qs} w={w} scrollWidth={sw} errors={errs}')
        errs_total.extend(errs)
        ctx.close()
        return
    Q='?now=2026-12-20T10:30'
    QW='?now=2026-12-21T10:42'  # Monday
    page(1440, qs=QW, name='1440-today.png')
    page(1440, qs=QW, name='1440-today-dark.png', scheme='dark')
    page(1440, qs=QW, route='#clients/c001', name='1440-clients.png')
    page(1240, qs=QW, name='1240-today.png')
    page(1240, qs=QW, name='1240-today-dark.png', scheme='dark')
    page(700, qs=QW, name='700-today.png')
    page(375, 812, qs=QW, name='375-today.png')
    page(375, 812, qs=QW, name='375-today-dark.png', scheme='dark')
    page(700, qs=QW, name='700-today-dark.png', scheme='dark')
    page(1240, qs=QW, route='#stats', name='1240-stats-dark.png', scheme='dark', full=True)
    page(1240, qs=QW, route='#clients', name='1240-clients-empty.png')
    page(1240, qs=Q, name='1240-weekend.png')
    page(1240, qs='?nostorage=1', name='1240-nostorage.png')
    page(1240, qs=QW, route='#clients/c001', name='1240-clients.png')
    page(375, 812, qs=QW, route='#clients/c001', name='375-client.png', full=True)
    page(1240, qs=QW, route='#reminders', name='1240-reminders.png')
    page(375, 812, qs=QW, route='#reminders', name='375-reminders.png')
    page(1240, qs=QW, route='#stats', name='1240-stats.png', full=True)
    page(375, 812, qs=QW, route='#stats', name='375-stats.png', full=True)
    page(700, qs=QW, route='#stats', name='700-stats.png', full=True)
    b.close()
print('TOTAL ERRORS', len(errs_total))
sys.exit(1 if errs_total else 0)
