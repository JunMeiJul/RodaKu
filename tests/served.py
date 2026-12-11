"""Serves the real site (Supabase mode, as on GitHub Pages) over http and checks: login screen, CSP, service worker, manifest, icons, error handling."""
import http.server, threading, socketserver, pathlib, json, sys, functools, urllib.request
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(root))); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start(); base = f'http://127.0.0.1:{port}/'
fails = []; ok = 0
def check(n, c, x=''):
    global ok
    if c: ok += 1; print('  ok  ' + n)
    else: fails.append(n); print('  FAIL ' + n, x)
for p in ['index.html', 'manifest.webmanifest', 'sw.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'vendor/supabase.js', 'css/app.css', 'js/app.js']:
    try: code = urllib.request.urlopen(base + p).status
    except Exception as e: code = str(e)
    check('serves ' + p, code == 200, code)
m = json.load(urllib.request.urlopen(base + 'manifest.webmanifest')); check('manifest has name, start_url, 3 icons', m['name'] == 'RodaKu' and m['start_url'] == './' and len(m['icons']) == 3)
with sync_playwright() as pw:
    br = pw.chromium.launch(); ctx = br.new_context(viewport={'width': 390, 'height': 844}, locale='id-ID'); pg = ctx.new_page(); errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type in ('error', 'warning') and 'ERR_NAME_NOT_RESOLVED' not in m.text and 'Failed to fetch' not in m.text else None)  # the sandbox cannot reach supabase.co: that failure is expected; pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
    pg.goto(base + 'index.html'); pg.wait_for_selector('#loginform')
    check('login screen shown when signed out', 'Masuk ke akunmu' in pg.inner_text('#app'))
    check('Supabase library loaded from the repo', pg.evaluate('typeof window.supabase.createClient') == 'function')
    pg.evaluate('navigator.serviceWorker.ready.then(()=>1)'); check('service worker registered', pg.evaluate('navigator.serviceWorker.getRegistration().then(r=>!!r)'))
    pg.click('button[data-mode=signup]'); check('can switch to sign-up', 'Buat akun' in pg.inner_text('#app'))
    pg.fill('#l-email', 'bukan-email'); pg.fill('#l-pass', 'abcdef'); pg.click('button[type=submit]'); check('invalid email is caught before any request', 'email yang valid' in pg.inner_text('#app'))
    pg.fill('#l-email', 'tes@contoh.com'); pg.fill('#l-pass', '123'); pg.click('button[type=submit]'); check('short password is caught', 'minimal 6' in pg.inner_text('#app'))
    pg.click('button[data-mode=signin]'); pg.fill('#l-email', 'tes@contoh.com'); pg.fill('#l-pass', 'abcdef'); pg.click('button[type=submit]'); pg.wait_for_selector('#loginform .error', timeout=20000)
    check('network failure shows a friendly message', 'Tidak bisa terhubung' in pg.inner_text('#app') or 'salah' in pg.inner_text('#app'), pg.inner_text('#app')[-200:])
    check('no CSP or script errors', not errs, str(errs[:4])); br.close()
srv.shutdown(); print('\n%d passed, %d failed' % (ok, len(fails))); sys.exit(1 if fails else 0)
