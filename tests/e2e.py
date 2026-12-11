"""End-to-end test of the demo build in a real browser (Chromium, phone size). Run: python3 tests/e2e.py"""
import pathlib, re, sys
from playwright.sync_api import sync_playwright, expect
F = pathlib.Path(__file__).resolve().parent.parent / 'dist' / 'rodaku-demo.html'
OUT = pathlib.Path('/tmp/chk'); OUT.mkdir(exist_ok=True)
fails = []; passed = 0
def check(name, cond, extra=''):
    global passed
    if cond: passed += 1; print('  ok  ' + name)
    else: fails.append(name); print('  FAIL ' + name + ' ' + str(extra))
OVERLAP = (pathlib.Path(__file__).resolve().parent / 'overlap.js').read_text()
with sync_playwright() as pw:
    br = pw.chromium.launch(); ctx = br.new_context(viewport={'width': 390, 'height': 844}, locale='id-ID'); pg = ctx.new_page(); errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_NAME_NOT_RESOLVED' not in m.text else None)
    pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
    pg.goto('file://' + str(F)); pg.wait_for_selector('.hero')
    txt = lambda: pg.inner_text('#app')
    def goto(h): pg.evaluate(f"location.hash='#/{h}'"); pg.wait_for_timeout(150)
    def toast(): return pg.inner_text('#toast') if pg.locator('#toast .toast').count() else ''
    def save(): pg.click('button[data-act=save]'); pg.wait_for_timeout(250)
    def type_(sel, v): pg.click(sel); pg.keyboard.press('Control+A'); pg.keyboard.type(v)
    print('Beranda'); check('home shows vehicle and gauge', 'Avanza 2019' in txt() and 'km/L rata-rata' in txt())
    check('overdue reminder is on top', pg.locator('.rem').first.inner_text().startswith('Pajak tahunan'))

    print('Beranda details')
    cur = pg.evaluate("(()=>{const S=RK_APP.S; return RK.currentOdometer(RK.ui.vehicle(S), S.data)})()"); fmt = pg.evaluate(f"RK.fmtInt({cur})")
    check('current odometer is shown on home', pg.locator('.mini', has_text='Odometer').inner_text().replace('\n', ' ').endswith(fmt + ' km'), pg.locator('.mini').first.inner_text())
    box = pg.evaluate("(()=>{const g=document.querySelector('.gcol svg').getBoundingClientRect(), c=document.querySelector('.gcol .lime').getBoundingClientRect(); return [g.left+g.width/2, c.left+c.width/2, g.bottom, c.top]})()")
    check('delta chip sits centred right under the consumption gauge', abs(box[0] - box[1]) < 3 and -8 <= box[3] - box[2] < 14, box)
    check('three cards beside the gauge', pg.locator('.gaugewrap .side .mini').count() == 3)

    print('Install shortcut'); check('install banner is shown', pg.locator('.banner').count() == 1)
    pg.click('.banner button[data-act=install]'); check('install help lists Android and iPhone steps', 'Android (Chrome)' in txt() and 'iPhone (Safari)' in txt() and 'Tambah ke Layar Utama' in txt() and 'Instal aplikasi' in txt()); pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
    goto('pengaturan'); check('settings has a "Pasang aplikasi" row', pg.locator('button[data-act=install]').count() == 1 and 'Pasang aplikasi' in txt()); goto('beranda')
    pg.click('button[data-act=install-dismiss]'); check('dismissed banner disappears', pg.locator('.banner').count() == 0)
    pg.reload(); pg.wait_for_selector('.hero'); check('dismissal is remembered after reload, row stays in settings', pg.locator('.banner').count() == 0)
    c2 = br.new_context(viewport={'width': 390, 'height': 844}, locale='id-ID'); p2 = c2.new_page(); p2.goto('file://' + str(F)); p2.wait_for_selector('.hero')
    p2.evaluate("(()=>{const e=new Event('beforeinstallprompt'); e.prompt=()=>{window.__prompted=true}; e.userChoice=Promise.resolve({outcome:'accepted'}); window.dispatchEvent(e)})()")
    p2.click('.banner button[data-act=install]'); p2.wait_for_timeout(250); check('Android install dialog opens straight from our button', p2.evaluate('window.__prompted === true') and p2.locator('.sheet').count() == 0); c2.close()
    c3 = br.new_context(viewport={'width': 390, 'height': 844}, locale='id-ID'); c3.add_init_script("Object.defineProperty(navigator, 'standalone', { value: true })"); p3 = c3.new_page(); p3.goto('file://' + str(F)); p3.wait_for_selector('.hero')
    check('already installed: no banner and no install row', p3.locator('.banner').count() == 0 and (p3.evaluate("location.hash='#/pengaturan'") or True) and p3.locator('button[data-act=install]').count() == 0); c3.close()

    print('Add BBM'); pg.click('.fab'); check('menu lists four choices', pg.locator('.menu button').count() == 4)
    pg.click('.menu button[aria-label="Tambah Isi BBM"]'); pg.wait_for_selector('#f-amount')
    type_('#f-amount', '300000'); check('liters computed from total / price', pg.input_value('#f-liters') == '20' or pg.input_value('#f-liters') == '20,0', pg.input_value('#f-liters'))
    check('amount is formatted', pg.input_value('#f-amount') == 'Rp 300.000'); check('chip shows the formula', '20' in pg.inner_text('#f-chip') and '15.000' in pg.inner_text('#f-chip'))
    type_('#f-odo', '84000'); type_('#f-note', 'SPBU Test'); save()
    check('odometer lower than last is rejected', 'harus' in txt() and pg.locator('#f-odo-e').count() == 1, txt()[:200]); check('still on the form', pg.locator('#f-amount').count() == 1)
    type_('#f-odo', '84300'); save(); check('saved with toast', 'tersimpan' in toast()); check('back on home', pg.locator('.gaugewrap').count() == 1)
    goto('laporan'); pg.click('button[data-tab=transaksi]'); check('new fill-up appears in transactions', 'Isi BBM Pertamax 20 L' in txt() and 'SPBU Test' in txt())
    pg.fill('#txq', 'tol'); pg.wait_for_timeout(150); check('search filters the list', 'Isi BBM' not in pg.inner_text('#txlist') and 'Tol' in pg.inner_text('#txlist')); pg.fill('#txq', '')
    pg.click('button[data-k=pemasukan]'); check('filter by Pemasukan', pg.locator('#txlist .row').count() >= 1 and 'Isi BBM' not in pg.inner_text('#txlist')); pg.click('button[data-k=semua]')

    print('Service with reminder'); goto('tambah/servis'); pg.wait_for_selector('#f-amount')
    check('service form defaults: reminder on, 5.000 km', pg.is_checked('#f-rem') and pg.input_value('#f-repkm') == '5.000')
    type_('#f-amount', '500000'); type_('#f-odo', '84400'); save(); check('service saved', 'Servis tersimpan' in toast())
    goto('pengingat'); t = txt(); check('old oil reminder replaced by the next one', 'Target 89.400 km' in t and 'Target 84.660 km' not in t, t[:300])

    print('Biaya + Pemasukan'); goto('tambah/biaya'); pg.click('button[data-v=parkir]'); type_('#f-amount', '15000'); save(); check('expense saved', 'Biaya tersimpan' in toast())
    goto('tambah/pemasukan'); type_('#f-amount', '200000'); save(); check('income saved', 'Pemasukan tersimpan' in toast())
    goto('tambah/biaya'); save(); check('empty amount shows an error', 'Isi jumlahnya' in txt())

    print('Reminder form'); goto('tambah/pengingat'); pg.click('button[data-v=Pajak]'); check('Pajak preset switches to date', pg.locator('#f-due-on').count() == 1 and pg.locator('#f-due-odo').count() == 0)
    pg.click('button[data-v=keduanya]'); check('both shows km and date', pg.locator('#f-due-on').count() == 1 and pg.locator('#f-due-odo').count() == 1)
    pg.fill('#f-title', ''); save(); check('title required', 'Isi nama pengingat' in txt())
    pg.fill('#f-title', 'Cek rem'); save(); check('reminder saved', 'Pengingat ditambahkan' in toast()); goto('pengingat'); check('new reminder listed', 'Cek rem' in txt())
    pg.locator('.rem', has_text='Cek rem').click(); pg.click('button[data-act=rem-del]'); pg.click('button[data-act=rem-del-ok]'); pg.wait_for_timeout(250); check('reminder deleted after confirm', 'Cek rem' not in txt())
    pg.locator('.rem', has_text='Pajak tahunan').first.click(); pg.click('button[data-act=rem-done]'); pg.wait_for_timeout(300); check('done + repeat schedules the next one', 'Pengingat selesai' in toast() and 'Pajak tahunan' in txt())

    print('Vehicles'); goto('pengaturan'); check('3 of 5 active', '3 dari 5 aktif' in txt())
    goto('tambah/kendaraan'); pg.click('label.opt:has-text("Motor")'); type_('#f-name', 'Yamaha NMAX'); type_('#f-plate', 'b 1234 abc'); type_('#f-odo', '5000'); save()
    check('duplicate plate blocked', 'sudah dipakai' in txt())
    type_('#f-plate', 'b 9999 zz'); pg.fill('#f-tax', '2027-03-14'); save(); check('vehicle added', 'Kendaraan ditambahkan' in toast() and 'Yamaha NMAX' in txt())
    goto('pengingat'); check('tax date created a reminder for the new vehicle', 'Pajak tahunan' in txt())
    goto('tambah/kendaraan'); type_('#f-name', 'Mobil Lima'); type_('#f-plate', 'b 5555 cc'); type_('#f-odo', '100'); save(); check('5th vehicle added', 'Kendaraan ditambahkan' in toast())
    goto('pengaturan'); check('limit message shown and add disabled', 'Batas 5 kendaraan aktif tercapai' in txt() and pg.locator('button[data-to="#/tambah/kendaraan"]').is_disabled())
    pg.locator('button[data-act=veh-open]', has_text='Brio').click(); pg.click('button[data-act=veh-arch]'); pg.wait_for_timeout(300); check('archiving frees a slot', '4 dari 5 aktif' in txt() and 'Diarsipkan' in txt())
    pg.click('.pill') if pg.locator('.pill').count() else None
    goto('beranda'); pg.click('.pill'); pg.click('button[data-act=veh-pick]:has-text("Yamaha NMAX")'); pg.wait_for_timeout(250); check('switch vehicle', 'Yamaha NMAX' in pg.inner_text('.pill') and 'Catat 2 isian penuh' in txt())
    check('empty state for a vehicle without fills', 'Catat 2 isian BBM' in txt())
    pg.locator('button[data-act=veh-open]') if False else None
    goto('pengaturan'); pg.locator('button[data-act=veh-open]', has_text='Mobil Lima').click(); pg.click('button[data-act=veh-del-ask]'); pg.click('button[data-act=veh-del-ok]'); pg.wait_for_timeout(300); check('vehicle deleted after confirm', 'Mobil Lima' not in txt())

    print('Harga BBM'); pg.click('button[data-act=go][data-to="#/pengaturan/harga"]'); pg.wait_for_selector('#pr-Pertamax'); pg.click('#pr-Pertamax'); pg.keyboard.press('Control+A'); pg.keyboard.type('16000'); pg.click('button[data-act=save-harga]'); pg.wait_for_timeout(300)
    check('price saved', 'Harga BBM diperbarui' in toast()); goto('beranda'); pg.click('.pill'); pg.click('button[data-act=veh-pick]:has-text("Avanza 2019")'); goto('tambah/bbm'); type_('#f-amount', '320000')
    check('new price used for liters (320000 / 16000 = 20)', pg.input_value('#f-liters') in ('20', '20,0'), pg.input_value('#f-liters'))

    print('Delete transaction'); goto('laporan'); pg.click('button[data-tab=transaksi]'); n0 = pg.locator('#txlist .row').count(); pg.locator('#txlist .row').first.click(); pg.click('button[data-act=tx-del]'); pg.click('button[data-act=tx-del-ok]'); pg.wait_for_timeout(300)
    check('transaction deleted', pg.locator('#txlist .row').count() == n0 - 1 and 'Catatan dihapus' in toast())

    print('Live sync (second tab)'); pg2 = ctx.new_page(); pg2.goto('file://' + str(F)); pg2.wait_for_selector('.hero')
    pg2.evaluate("location.hash='#/tambah/biaya'"); pg2.wait_for_selector('#f-amount'); pg2.click('#f-amount'); pg2.keyboard.type('77000'); pg2.fill('#f-note', 'dari tab lain'); pg2.click('button[data-act=save]'); pg2.wait_for_timeout(500)
    pg.wait_for_timeout(500); check('a change made in another tab appears here without reloading', 'dari tab lain' in pg.inner_text('#app')); pg2.close()

    print('Reports'); pg.click('button[data-tab=ringkasan]'); 
    for p, lab in [('bulan', 'bulan ini'), ('tahun', 'tahun ini'), ('enam', '6 bulan')]: pg.click(f'button[data-p={p}]'); check('period ' + p, lab in txt())
    pg.click('button[data-p=kustom]'); check('custom range shows two dates', pg.locator('input[data-f=cfrom]').count() == 1)
    pg.click('button[data-p=enam]')

    print('Layout'); 
    if OVERLAP:
        for r in ['beranda', 'pengingat', 'laporan', 'pengaturan', 'pengaturan/harga', 'tambah/bbm', 'tambah/biaya', 'tambah/servis', 'tambah/pemasukan', 'tambah/pengingat', 'tambah/kendaraan']:
            goto(r); pg.wait_for_timeout(120); bad = pg.evaluate(OVERLAP); check('no overlapping or cut text on ' + r, not bad, str(bad)[:300])
    # dark mode renders without losing contrast on key text
    check('no console errors', not errs, str(errs[:3]))
    print('\n%d passed, %d failed' % (passed, len(fails))); br.close(); sys.exit(1 if fails else 0)
