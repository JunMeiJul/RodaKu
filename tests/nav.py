"""Back-button behaviour (Android / iPhone): tabs must not stack up history. Run: python3 tests/nav.py"""
import pathlib, sys
from playwright.sync_api import sync_playwright
F = 'file://' + str(pathlib.Path(__file__).resolve().parent.parent / 'dist' / 'rodaku-demo.html')
passed = 0; fails = []
def check(n, c, x=''):
    global passed
    if c: passed += 1; print('  ok  ' + n)
    else: fails.append(n); print('  FAIL ' + n, x)
def fresh(br, hash_=''):
    pg = br.new_context(viewport={'width': 390, 'height': 844}, locale='id-ID').new_page(); pg.goto('about:blank'); pg.goto(F + hash_); pg.wait_for_selector('.hero'); return pg
def tab(pg, name): pg.click(f'.tabs a[href="#/{name}"]'); pg.wait_for_timeout(120)
hash_ = lambda pg: pg.evaluate('location.hash')
def back(pg): pg.go_back(); pg.wait_for_timeout(200)
def left_app(pg): return 'rodaku-demo' not in pg.url
with sync_playwright() as pw:
    br = pw.chromium.launch()
    print('The reported bug: many tab switches, then Back')
    pg = fresh(br); n0 = pg.evaluate('history.length')
    for t in ['pengingat', 'laporan', 'pengaturan', 'pengingat', 'pengaturan']: tab(pg, t)
    check('tab switches add at most one history entry', pg.evaluate('history.length') - n0 <= 1, pg.evaluate('history.length') - n0)
    check('current tab is Pengaturan', hash_(pg) == '#/pengaturan' and pg.locator('.tabs a[aria-current=page]').inner_text().strip() == 'Pengaturan')
    back(pg); check('Back goes straight to Beranda (not through every tab)', hash_(pg) == '#/beranda' and pg.locator('.gaugewrap').count() == 1, hash_(pg))
    back(pg); check('Back again leaves the app', left_app(pg), pg.url)
    print('Beranda tab and links'); pg = fresh(br); tab(pg, 'laporan'); tab(pg, 'beranda'); check('tapping Beranda tab shows Beranda', hash_(pg) == '#/beranda'); back(pg); check('and Back then leaves the app (no loop)', left_app(pg), pg.url)
    pg = fresh(br); pg.click('a[href="#/pengingat"].bellbtn'); check('bell opens Pengingat', hash_(pg) == '#/pengingat'); back(pg); check('Back from bell returns to Beranda', hash_(pg) == '#/beranda')
    pg = fresh(br); pg.click('.sec a[href="#/pengingat"]'); back(pg); check('"Lihat semua" then Back returns to Beranda', hash_(pg) == '#/beranda'); back(pg); check('then leaves the app', left_app(pg))
    print('Forms'); pg = fresh(br); pg.click('.fab'); pg.click('.menu button[aria-label="Tambah Isi BBM"]'); pg.wait_for_selector('#f-amount'); pg.click('button[data-act=cancel]'); pg.wait_for_timeout(200)
    check('Batal returns to Beranda', hash_(pg) == '#/beranda' and pg.locator('.gaugewrap').count() == 1); back(pg); check('Back after Batal leaves the app (does not reopen the form)', left_app(pg), pg.url)
    pg = fresh(br); tab(pg, 'laporan'); pg.click('.fab'); pg.click('.menu button[aria-label="Tambah Biaya (tol, parkir, pajak, dll)"]'); pg.wait_for_selector('#f-amount'); pg.click('#f-amount'); pg.keyboard.type('15000'); pg.click('button[data-act=save]'); pg.wait_for_timeout(400)
    check('saving returns to the tab it was opened from', hash_(pg) == '#/laporan', hash_(pg)); back(pg); check('Back after saving goes to Beranda, not back into the form', hash_(pg) == '#/beranda' and pg.locator('#f-amount').count() == 0, hash_(pg))
    pg = fresh(br); tab(pg, 'pengaturan'); pg.click('button[data-to="#/pengaturan/harga"]'); pg.wait_for_selector('#pr-Pertamax'); pg.click('button[data-act=up]'); pg.wait_for_timeout(200)
    check('Harga BBM: the arrow goes back to Pengaturan', hash_(pg) == '#/pengaturan'); back(pg); check('and Back then goes to Beranda', hash_(pg) == '#/beranda')
    pg = fresh(br); tab(pg, 'pengaturan'); pg.click('button[data-to="#/pengaturan/harga"]'); pg.wait_for_selector('#pr-Pertamax'); back(pg); check('system Back from Harga BBM returns to Pengaturan', hash_(pg) == '#/pengaturan')
    print('Reload and deep links'); pg = fresh(br, '#/laporan'); tab(pg, 'beranda'); check('opening on a tab then tapping Beranda works', hash_(pg) == '#/beranda'); back(pg); check('and Back leaves the app', left_app(pg))
    pg = fresh(br); tab(pg, 'laporan'); pg.reload(); pg.wait_for_selector('.hero'); tab(pg, 'pengaturan'); back(pg); check('after a reload Back still goes to Beranda', hash_(pg) == '#/beranda', hash_(pg))
    br.close()
print('\n%d passed, %d failed' % (passed, len(fails))); sys.exit(1 if fails else 0)
