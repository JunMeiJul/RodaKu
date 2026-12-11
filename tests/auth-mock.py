"""Login + live-sync test. Runs the REAL site and the REAL supabase-js client against a mock Supabase server
(Auth, REST and Realtime), because the sandbox cannot reach supabase.co. It proves the client flow, request shapes and UI.
It does not prove the hosted project's settings (e.g. whether "Confirm email" is on): see README. Run: python3 tests/auth-mock.py"""
import base64, http.server, json, pathlib, re, socketserver, sys, threading, time, uuid, functools, urllib.parse, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SB = 'https://bmweldruwfaqyyxaqxsn.supabase.co'
KEY = re.search(r"supabaseKey: '([^']+)'", (ROOT / 'js' / 'config.js').read_text()).group(1)
b64 = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).rstrip(b'=').decode()
def jwt(u, ttl=3600): return b64({'alg': 'HS256', 'typ': 'JWT'}) + '.' + b64({'sub': u['id'], 'email': u['email'], 'role': 'authenticated', 'aud': 'authenticated', 'exp': int(time.time()) + ttl}) + '.sig'
CORS = {'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, prefer, accept, accept-profile, content-profile, range, range-unit, x-supabase-api-version', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-expose-headers': 'content-range'}

def schema_columns():
    sql = (ROOT / 'supabase' / 'schema.sql').read_text(); cols = {}
    for t, body in re.findall(r'create table public\.(rk_\w+) \((.*?)\n\);', sql, re.S):
        cols[t] = {ln.split()[0] for ln in body.split('\n') if ln.startswith('  ') and not ln.startswith('   ') and ln.split()[0] not in ('foreign', 'constraint', 'unique', 'primary')}
    return cols
COLS = schema_columns()
class Mock:
    def __init__(self): self.users = {}; self.tokens = {}; self.db = {}; self.log = []; self.confirm_required = True; self.expired = False; self.ws = []; self.ids = {}
    def user_json(self, u): return {'id': u['id'], 'aud': 'authenticated', 'role': 'authenticated', 'email': u['email'], 'email_confirmed_at': '2026-12-08T00:00:00Z' if u['confirmed'] else None, 'app_metadata': {}, 'user_metadata': {}, 'created_at': '2026-12-08T00:00:00Z'}
    def session(self, u):
        t = jwt(u); self.tokens[t] = u; return {'access_token': t, 'token_type': 'bearer', 'expires_in': 3600, 'expires_at': int(time.time()) + 3600, 'refresh_token': 'r-' + u['id'], 'user': self.user_json(u)}
    def confirm(self, email): self.users[email]['confirmed'] = True
    def broadcast(self, table, typ, rec, old=None):
        for ws, topic in list(self.ws):
            ws.send(json.dumps({'topic': topic, 'event': 'postgres_changes', 'ref': None, 'payload': {'ids': [self.ids.get(table, 0)], 'data': {'schema': 'public', 'table': table, 'commit_timestamp': '2026-12-08T00:00:00Z', 'type': typ, 'record': rec or {}, 'old_record': old or {}, 'columns': [], 'errors': None}}}))
    def rows(self, t): return self.db.setdefault(t, [])
    def handle(self, route, req):
        u = urllib.parse.urlparse(req.url); path = u.path; q = urllib.parse.parse_qs(u.query); m = req.method; h = {k.lower(): v for k, v in req.headers.items()}
        def out(status=200, body=None, extra=None):
            hh = dict(CORS); hh['content-type'] = 'application/json'; hh.update(extra or {})
            route.fulfill(status=status, headers=hh, body='' if body is None else json.dumps(body))
        if m == 'OPTIONS': return route.fulfill(status=204, headers=CORS, body='')
        body = {}
        try: body = json.loads(req.post_data or '{}')
        except Exception: pass
        self.log.append((m, path + ('?' + u.query if u.query else ''), h, body))
        # ---------- Auth ----------
        if path == '/auth/v1/signup':
            e = body['email'].lower()
            if e in self.users: return out(422, {'code': 422, 'error_code': 'user_already_exists', 'msg': 'User already registered'})
            self.users[e] = {'id': str(uuid.uuid4()), 'email': e, 'password': body['password'], 'confirmed': not self.confirm_required}
            return out(200, self.user_json(self.users[e]) if self.confirm_required else self.session(self.users[e]))
        if path == '/auth/v1/token' and q.get('grant_type') == ['password']:
            e = body['email'].lower(); usr = self.users.get(e)
            if not usr or usr['password'] != body['password']: return out(400, {'code': 400, 'error_code': 'invalid_credentials', 'msg': 'Invalid login credentials'})
            if not usr['confirmed']: return out(400, {'code': 400, 'error_code': 'email_not_confirmed', 'msg': 'Email not confirmed'})
            return out(200, self.session(usr))
        if path == '/auth/v1/token' and q.get('grant_type') == ['refresh_token']:
            usr = next((x for x in self.users.values() if 'r-' + x['id'] == body.get('refresh_token')), None)
            return out(200, self.session(usr)) if usr and not self.expired else out(400, {'code': 400, 'error_code': 'refresh_token_not_found', 'msg': 'Invalid Refresh Token'})
        if path == '/auth/v1/logout': return out(204)
        if path == '/auth/v1/recover': return out(200, {})
        if path == '/auth/v1/user':
            usr = self.tokens.get(h.get('authorization', '').replace('Bearer ', ''))
            if not usr: return out(401, {'code': 401, 'msg': 'invalid JWT'})
            if m == 'PUT': usr['password'] = body['password']
            return out(200, self.user_json(usr))
        # ---------- REST ----------
        mt = re.match(r'/rest/v1/(rk_\w+)$', path)
        if mt:
            t = mt.group(1); usr = self.tokens.get(h.get('authorization', '').replace('Bearer ', ''))
            if self.expired or not usr: return out(401, {'code': 'PGRST303', 'message': 'JWT expired'})
            for col in re.findall(r'([a-z_]+)\.(?:asc|desc)', (q.get('order') or [''])[0]):
                if col not in COLS[t]: return out(400, {'code': '42703', 'message': f'column {t}.{col} does not exist'})
            for k_ in (q.get('select') or ['*'])[0].split(','):
                if k_ != '*' and k_ not in COLS[t]: return out(400, {'code': '42703', 'message': f'column {t}.{k_} does not exist'})
            if m in ('POST', 'PATCH'):
                for it in (body if isinstance(body, list) else [body]):
                    bad = [c for c in it if c not in COLS[t]]
                    if bad: return out(400, {'code': 'PGRST204', 'message': f"Could not find the '{bad[0]}' column of '{t}' in the schema cache"})
            single = 'vnd.pgrst.object' in h.get('accept', ''); prefer = h.get('prefer', ''); own = lambda r: r.get('user_id') == usr['id']
            if m == 'GET': return out(200, [r for r in self.rows(t) if own(r)])
            if m == 'POST':
                items = body if isinstance(body, list) else [body]; saved = []
                for it in items:
                    if it.get('user_id') not in (None, usr['id']): return out(403, {'code': '42501', 'message': 'new row violates row-level security policy'})
                    it = dict(it); it['user_id'] = usr['id']
                    if 'on_conflict' in q:
                        ex = next((r for r in self.rows(t) if own(r) and r['fuel_type'] == it['fuel_type']), None)
                        if ex and 'ignore-duplicates' in prefer: continue
                        if ex: ex.update(it); saved.append(ex); self.broadcast(t, 'UPDATE', ex); continue
                    if t == 'rk_vehicles':
                        if sum(1 for r in self.rows(t) if own(r) and not r.get('archived')) >= 5 and not it.get('archived'): return out(400, {'code': 'P0001', 'message': 'Batas 5 kendaraan aktif tercapai. Arsipkan satu kendaraan dulu.'})
                        if it.get('plate') and any(own(r) and (r.get('plate') or '').upper() == it['plate'].upper() for r in self.rows(t)): return out(409, {'code': '23505', 'message': 'duplicate key value violates unique constraint "rk_vehicles_plate_uq"'})
                    if t != 'rk_fuel_prices': it.setdefault('id', str(uuid.uuid4())); it.setdefault('created_at', '2026-12-08T00:00:00+00:00'); it.setdefault('archived', False) if t == 'rk_vehicles' else None
                    self.rows(t).append(it); saved.append(it); self.broadcast(t, 'INSERT', it)
                if 'return=representation' in prefer: return out(201, saved[0] if single and saved else saved)
                return out(201)
            idv = (q.get('id') or [''])[0].replace('eq.', '')
            if m == 'PATCH':
                r = next((r for r in self.rows(t) if own(r) and r.get('id') == idv), None)
                if not r: return out(406, {'code': 'PGRST116', 'message': 'The result contains 0 rows'})
                r.update(body); self.broadcast(t, 'UPDATE', r); return out(200, r if single else [r])
            if m == 'DELETE':
                gone = [r for r in self.rows(t) if own(r) and r.get('id') == idv]; self.db[t] = [r for r in self.rows(t) if r not in gone]
                for r in gone: self.broadcast(t, 'DELETE', None, {'id': r['id']})
                return out(204)
        return out(404, {'message': 'mock: no handler for ' + m + ' ' + path})
    def on_ws(self, ws):
        topic = {'t': None}
        def on_msg(raw):
            msg = json.loads(raw); ev = msg.get('event')
            if ev == 'phx_join':
                topic['t'] = msg['topic']; pcs = []
                for b in msg['payload']['config'].get('postgres_changes', []):
                    self.ids[b['table']] = len(self.ids) + 1; pcs.append({'id': self.ids[b['table']], **b})
                self.ws.append((ws, msg['topic'])); ws.send(json.dumps({'topic': msg['topic'], 'event': 'phx_reply', 'ref': msg['ref'], 'payload': {'status': 'ok', 'response': {'postgres_changes': pcs}}}))
            elif ev in ('heartbeat', 'access_token'): ws.send(json.dumps({'topic': msg['topic'], 'event': 'phx_reply', 'ref': msg['ref'], 'payload': {'status': 'ok', 'response': {}}}))
        ws.on_message(on_msg)

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(ROOT))); threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
passed = 0; fails = []
def check(n, c, x=''):
    global passed
    if c: passed += 1; print('  ok  ' + n)
    else: fails.append(n); print('  FAIL ' + n, str(x)[:300])
mock = Mock()
with sync_playwright() as pw:
    br = pw.chromium.launch(); ctx = br.new_context(viewport={'width': 390, 'height': 844}, locale='id-ID'); errs = []
    ctx.route(SB + '/**', mock.handle); ctx.route_web_socket(re.compile(r'wss://bmweldruwfaqyyxaqxsn\.supabase\.co/realtime/.*'), mock.on_ws)
    pg = ctx.new_page(); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_NAME_NOT_RESOLVED' not in m.text and 'Failed to load resource' not in m.text else None)  # 400/401 responses are deliberate in this test; pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
    app = lambda: pg.inner_text('#app'); alert = lambda: pg.inner_text('#loginform .error') if pg.locator('#loginform .error').count() else ''
    def login(email, pw_, mode='signin'):
        pg.click(f'button[data-mode={mode}]') if pg.locator(f'button[data-mode={mode}]').count() else None
        pg.fill('#l-email', email); pg.fill('#l-pass', pw_); pg.click('#loginform button[type=submit]'); pg.wait_for_timeout(500)
    def live_ok():
        pg.evaluate("location.hash='#/pengaturan'"); pg.click('button[data-act=acct]'); pg.wait_for_selector('.sheet'); t = pg.inner_text('.sheet'); pg.click('.sheet .grab', force=True) if False else pg.keyboard.press('Escape'); return 'Aktif' in t
    pg.goto(BASE); pg.wait_for_selector('#loginform')
    print('Sign up'); pg.click('button[data-mode=signup]'); pg.fill('#l-email', 'Budi@Contoh.com'); pg.fill('#l-pass', 'rahasia1'); pg.click('#loginform button[type=submit]'); pg.wait_for_selector('#loginform [role=status]')
    check('sign-up with email confirmation asks to check email', 'Cek email' in pg.inner_text('#loginform [role=status]')); check('back on the sign-in tab', 'Masuk ke akunmu' in app())
    print('Sign in rules'); login('budi@contoh.com', 'rahasia1'); check('unconfirmed email is refused with a clear message', 'belum dikonfirmasi' in alert(), alert())
    mock.confirm('budi@contoh.com'); login('budi@contoh.com', 'salah-salah'); check('wrong password is refused', 'Email atau kata sandi salah' in alert(), alert())
    login('budi@contoh.com', 'rahasia1'); pg.wait_for_selector('.hero .big, .login .empty, .empty', timeout=8000); check('correct credentials open the app', 'Belum ada kendaraan' in app() and 'Masuk ke akunmu' not in app(), app()[:120])
    tok = [x for x in mock.log if x[1].startswith('/auth/v1/token') and x[3].get('password') == 'rahasia1'][-1]
    check('sign-in request carries the publishable key', tok[2].get('apikey') == KEY)
    rest = [x for x in mock.log if x[1].startswith('/rest/v1/rk_') and x[0] == 'GET']
    check('data is read from all 7 rk_ tables with the user token', len({x[1].split('?')[0] for x in rest}) == 7 and all(x[2].get('authorization', '').startswith('Bearer ey') and x[2].get('apikey') == KEY for x in rest))
    uid = mock.users['budi@contoh.com']['id']; check('default fuel prices were created for the new account', sorted(r['fuel_type'] for r in mock.rows('rk_fuel_prices') if r['user_id'] == uid) == ['Pertalite', 'Pertamax', 'Pertamax Turbo', 'Solar'])
    check('live sync connected', live_ok())
    print('Saving with a real session'); pg.click('button[data-to="#/tambah/kendaraan"]') if pg.locator('button[data-to="#/tambah/kendaraan"]').count() else pg.evaluate("location.hash='#/tambah/kendaraan'")
    pg.wait_for_selector('#f-name'); pg.fill('#f-name', 'Avanza 2019'); pg.fill('#f-plate', 'b 1234 abc'); pg.fill('#f-odo', '84210'); pg.click('button[data-act=save]'); pg.wait_for_timeout(600)
    veh = [r for r in mock.rows('rk_vehicles') if r['user_id'] == uid]; check('vehicle saved for this user only', len(veh) == 1 and veh[0]['plate'] == 'B 1234 ABC' and veh[0]['odometer_start'] == 84210, veh)
    check('home shows the new vehicle', 'Avanza 2019' in app())
    pg.evaluate("location.hash='#/pengaturan'"); pg.wait_for_timeout(200); check('own insert echoed by realtime is not duplicated', pg.locator('button[data-act=veh-open]').count() == 1)
    print('Live sync from another device'); remote = {'id': str(uuid.uuid4()), 'user_id': uid, 'vehicle_id': veh[0]['id'], 'occurred_on': '2026-12-07', 'kind': 'tol', 'amount': 24000, 'odometer': None, 'note': 'dari HP lain', 'created_at': '2026-12-08T01:00:00+00:00'}
    pg.evaluate("location.hash='#/laporan'"); pg.click('button[data-tab=transaksi]'); pg.click('button[data-p=tahun]'); mock.rows('rk_expenses').append(remote); mock.broadcast('rk_expenses', 'INSERT', remote); pg.wait_for_timeout(400)
    check('a record added elsewhere appears without reloading', 'dari HP lain' in app())
    mock.rows('rk_expenses').remove(remote); mock.broadcast('rk_expenses', 'DELETE', None, {'id': remote['id']}); pg.wait_for_timeout(400); check('a record deleted elsewhere disappears', 'dari HP lain' not in app())
    print('Session'); pg.reload(); pg.wait_for_selector('.tabs, #loginform'); check('reload keeps the user signed in', 'Masuk ke akunmu' not in app() and 'Avanza 2019' in app())
    print('Password reset'); pg.evaluate("location.hash='#/pengaturan'"); pg.click('button[data-act=acct]'); pg.click('button[data-act=signout]'); pg.wait_for_selector('#loginform'); check('sign out returns to the login screen', 'Masuk ke akunmu' in app())
    pg.reload(); pg.wait_for_selector('#loginform'); check('still signed out after reload', 'Masuk ke akunmu' in app())
    pg.click('button[data-mode=forgot]'); check('forgot-password screen has no password field', pg.locator('#l-pass').count() == 0 and 'Lupa kata sandi' in app())
    pg.fill('#l-email', 'budi@contoh.com'); pg.click('#loginform button[type=submit]'); pg.wait_for_selector('#loginform [role=status]'); rec = [x for x in mock.log if x[1].startswith('/auth/v1/recover')]
    check('reset email requested with a redirect back to the app', len(rec) == 1 and rec[0][3]['email'] == 'budi@contoh.com' and 'redirect_to=' + urllib.parse.quote(BASE, safe='') in rec[0][1], rec[:1]); check('message does not reveal whether the email exists', 'Jika email terdaftar' in app())
    tk = jwt(mock.users['budi@contoh.com']); mock.tokens[tk] = mock.users['budi@contoh.com']
    pg.goto('about:blank'); pg.goto(BASE + '#access_token=' + tk + '&refresh_token=r-' + uid + '&expires_in=3600&token_type=bearer&type=recovery'); pg.wait_for_selector('#recoveryform', timeout=8000); check('recovery link opens the new-password screen', 'Buat kata sandi baru' in app())
    pg.fill('#r-pass', 'barubaru1'); pg.fill('#r-pass2', 'beda-beda'); pg.click('#recoveryform button[type=submit]'); pg.wait_for_timeout(200); check('mismatching passwords are rejected', 'harus sama' in app())
    pg.fill('#r-pass', 'baru'); pg.fill('#r-pass2', 'baru'); pg.click('#recoveryform button[type=submit]'); pg.wait_for_timeout(200); check('short password is rejected', 'minimal 6' in app())
    pg.fill('#r-pass', 'barubaru1'); pg.fill('#r-pass2', 'barubaru1'); pg.click('#recoveryform button[type=submit]'); pg.wait_for_selector('.tabs', timeout=8000)
    check('new password saved and the app opens', mock.users['budi@contoh.com']['password'] == 'barubaru1' and 'Avanza 2019' in app())
    pg.evaluate("location.hash='#/pengaturan'"); pg.click('button[data-act=acct]'); pg.click('button[data-act=signout]'); pg.wait_for_selector('#loginform'); login('budi@contoh.com', 'rahasia1'); check('old password no longer works', 'Email atau kata sandi salah' in alert()); login('budi@contoh.com', 'barubaru1'); pg.wait_for_selector('.tabs', timeout=8000); check('new password works', 'Avanza 2019' in app())
    print('Expired session'); mock.expired = True; pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(400)
    srv_msg = [x for x in mock.log if x[1].startswith('/rest/v1/rk_') and x[0] == 'GET']
    pg.reload(); pg.wait_for_selector('#loginform, .tabs, .empty', timeout=8000); pg.wait_for_timeout(600)
    check('a rejected token sends the user back to sign in with a clear message', 'Masuk ke akunmu' in app() and 'Sesi berakhir' in app(), app()[:200])
    check('no console errors', not errs, errs[:3]); br.close()
srv.shutdown(); print('\n%d passed, %d failed' % (passed, len(fails))); sys.exit(1 if fails else 0)
