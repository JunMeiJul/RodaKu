import sys, pathlib
from playwright.sync_api import sync_playwright
f = pathlib.Path(__file__).resolve().parent.parent / 'dist' / 'rodaku-demo.html'
with sync_playwright() as pw:
    br = pw.chromium.launch(); pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
    pg.on('console', lambda m: errs.append(m.type + ': ' + m.text) if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: errs.append('PAGEERROR: ' + str(e)))
    pg.goto('file://' + str(f)); pg.wait_for_timeout(600)
    print('title:', pg.title()); print('hash routes:')
    for r in ['beranda', 'pengingat', 'laporan', 'pengaturan', 'pengaturan/harga', 'tambah/bbm', 'tambah/biaya', 'tambah/servis', 'tambah/pemasukan', 'tambah/pengingat', 'tambah/kendaraan']:
        pg.evaluate(f"location.hash='#/{r}'"); pg.wait_for_timeout(250)
        txt = pg.inner_text('#app')[:60].replace('\n', ' | ')
        pg.screenshot(path=f'/tmp/chk/app_{r.replace("/", "_")}.png')
        print(' ', r, '->', txt)
    print('errors:', errs or 'none'); br.close()
