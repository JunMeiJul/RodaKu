// Checks that the Supabase adapter sends the right queries (with a fake client; no network needed).
const assert = require('assert');
global.window = global; global.localStorage = { getItem() { return null; }, setItem() {} };
const fs = require('fs'), path = require('path');
// real column names, parsed from supabase/schema.sql: every query the app sends must use columns that exist
const COLS = {}; for (const [, tb, body] of fs.readFileSync(path.join(__dirname, '../supabase/schema.sql'), 'utf8').matchAll(/create table public\.(rk_\w+) \(([\s\S]*?)\n\);/g))
  COLS[tb] = new Set(body.split('\n').filter((l) => /^  \S/.test(l)).map((l) => l.trim().split(/\s+/)[0]).filter((w) => !['foreign', 'constraint', 'unique', 'primary'].includes(w)));
const calls = []; let fail = null;
const builder = (table) => { const q = { table, ops: [] }; const api = new Proxy({}, { get: (_, op) => {
  if (op === 'then') return (res) => { calls.push(q); const r = fail && fail(q) ? { data: null, error: fail(q) } : { data: q.ops.some((o) => o[0] === 'single') ? { id: 'new', ...(q.ops.find((o) => o[0] === 'insert') || [0, {}])[1] } : (table === 'rk_fuel_prices' && q.ops.some((o) => o[0] === 'select') && !q.seeded ? [] : []), error: null }; return Promise.resolve(res(r)); };
  return (...a) => { q.ops.push([op, ...a]); return api; }; } }); return api; };
const chans = []; const authCbs = []; let resetArgs = null, updArgs = null;
global.supabase = { createClient: (url, key) => ({ _url: url, _key: key, from: builder,
  channel: (name) => { const c = { name, ons: [], on(t, f, cb) { c.ons.push({ t, f, cb }); return c; }, subscribe(cb) { c.statusCb = cb; return c; } }; chans.push(c); return c; }, removeChannel: (c) => { c.removed = true; },
  auth: { onAuthStateChange: (cb) => { authCbs.push(cb); return { data: { subscription: { unsubscribe() { authCbs.length = 0; } } } }; },
    resetPasswordForEmail: async (e, o) => { resetArgs = [e, o]; return { error: null }; }, updateUser: async (a) => { updArgs = a; return { error: null }; }, getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'a@b.co' } } } }), signInWithPassword: async () => ({ data: null, error: { message: 'Invalid login credentials' } }), signUp: async () => ({ data: { session: null, user: { id: 'u1' } }, error: null }), signOut: async () => ({}) } }) };
require('../js/lib.js'); const RK = require('../js/data.js');
let n = 0; const t = async (name, fn) => { try { await fn(); n++; console.log('  ok  ' + name); } catch (e) { console.error('  FAIL ' + name + '\n       ' + e.message); process.exitCode = 1; } };
(async () => {
  const api = RK.makeData({ mode: 'supabase', supabaseUrl: 'https://x.supabase.co', supabaseKey: 'sb_publishable_x' });
  await t('session returns the signed-in user', async () => { assert.deepStrictEqual(await api.session(), { id: 'u1', email: 'a@b.co' }); });
  await t('wrong password gives a friendly message', async () => { await assert.rejects(api.signIn('a@b.co', 'x'), /Email atau kata sandi salah/); });
  await t('sign up without a session asks for email confirmation', async () => { assert.deepStrictEqual(await api.signUp('a@b.co', 'secret1'), { needsConfirm: true }); });
  await t('loadAll reads all 7 rk_ tables, first page 0-999, and seeds default prices when empty', async () => {
    calls.length = 0; const d = await api.loadAll();
    const names = calls.filter((c) => c.ops.some((o) => o[0] === 'select')).map((c) => c.table).sort();
    assert.ok(['rk_expenses', 'rk_fuel_prices', 'rk_incomes', 'rk_refuellings', 'rk_reminders', 'rk_services', 'rk_vehicles'].every((x) => names.includes(x)), names.join());
    assert.ok(calls.every((c) => c.table.startsWith('rk_')), 'only rk_ tables');
    assert.deepStrictEqual(calls[0].ops.find((o) => o[0] === 'range').slice(1), [0, 999]);
    const seed = calls.find((c) => c.ops.some((o) => o[0] === 'upsert')); assert.ok(seed, 'seed upsert'); const up = seed.ops.find((o) => o[0] === 'upsert');
    assert.strictEqual(up[1].length, 4); assert.deepStrictEqual(up[2], { onConflict: 'user_id,fuel_type', ignoreDuplicates: true }); assert.ok(up[1].every((r) => r.user_id === 'u1')); });
  await t('every column the app sends or orders by exists in the database schema', async () => {
    calls.length = 0; await api.loadAll(); await api.insert('vehicles', { kind: 'mobil', name: 'A', plate: null, odometer_start: 0, tax_due_on: null }); await api.setPrice('Pertamax', 16000);
    const bad = [];
    for (const c of calls) for (const o of c.ops) {
      if (o[0] === 'order' && !COLS[c.table].has(o[1])) bad.push(c.table + ' order ' + o[1]);
      if (['insert', 'upsert'].includes(o[0])) for (const r of [].concat(o[1])) for (const k of Object.keys(r)) if (!COLS[c.table].has(k)) bad.push(c.table + ' column ' + k);
    }
    assert.deepStrictEqual(bad, []); assert.ok(COLS.rk_fuel_prices.has('updated_at') && !COLS.rk_fuel_prices.has('created_at')); });
  await t('insert sends the row to the right table and returns the saved row', async () => { calls.length = 0; const r = await api.insert('vehicles', { name: 'A' }); assert.strictEqual(calls[0].table, 'rk_vehicles'); assert.strictEqual(r.name, 'A'); });
  await t('update and remove filter by id', async () => { calls.length = 0; await api.update('reminders', 'r1', { done_at: 'x' }); await api.remove('services', 's1');
    assert.deepStrictEqual(calls[0].ops.find((o) => o[0] === 'eq').slice(1), ['id', 'r1']); assert.strictEqual(calls[1].table, 'rk_services'); assert.deepStrictEqual(calls[1].ops.find((o) => o[0] === 'eq').slice(1), ['id', 's1']); });
  await t('setPrice upserts on (user_id, fuel_type)', async () => { calls.length = 0; await api.setPrice('Pertamax', 16000); const up = calls[0].ops.find((o) => o[0] === 'upsert'); assert.strictEqual(up[1].price, 16000); assert.strictEqual(up[1].user_id, 'u1'); assert.strictEqual(up[2].onConflict, 'user_id,fuel_type'); });
  await t('server errors become friendly messages', async () => {
    fail = () => ({ code: '23505', message: 'duplicate key value violates unique constraint' }); await assert.rejects(api.insert('vehicles', {}), /Plat nomor ini sudah dipakai/);
    fail = () => ({ code: 'P0001', message: 'Batas 5 kendaraan aktif tercapai. Arsipkan satu kendaraan dulu.' }); await assert.rejects(api.insert('vehicles', {}), /Batas 5 kendaraan aktif/);
    fail = () => ({ message: 'TypeError: Failed to fetch' }); await assert.rejects(api.insert('vehicles', {}), /Tidak bisa terhubung/); fail = null; });
  await t('realtime: subscribes to all 7 tables and maps events', async () => {
    const got = []; const stat = []; const off = api.subscribe((e) => got.push(e), (s) => stat.push(s)); const c = chans[chans.length - 1];
    assert.strictEqual(c.ons.length, 7); assert.ok(c.ons.every((o) => o.t === 'postgres_changes' && o.f.event === '*' && o.f.schema === 'public' && o.f.table.startsWith('rk_')));
    const veh = c.ons.find((o) => o.f.table === 'rk_vehicles'); veh.cb({ eventType: 'INSERT', new: { id: 'v1' }, old: {} }); veh.cb({ eventType: 'DELETE', new: {}, old: { id: 'v1' } });
    assert.deepStrictEqual(got.map((g) => [g.key, g.type, (g.row || {}).id, (g.old || {}).id]), [['vehicles', 'INSERT', 'v1', undefined], ['vehicles', 'DELETE', undefined, 'v1']]);
    c.statusCb('SUBSCRIBED'); assert.deepStrictEqual(stat, ['SUBSCRIBED']); off(); assert.strictEqual(c.removed, true); });
  await t('password reset sends the email with a redirect back to the app', async () => { global.location = { origin: 'https://u.github.io', pathname: '/rodaku/' }; await api.resetPassword('a@b.co'); assert.deepStrictEqual(resetArgs, ['a@b.co', { redirectTo: 'https://u.github.io/rodaku/' }]); });
  await t('new password is sent with updateUser', async () => { await api.updatePassword('baru123'); assert.deepStrictEqual(updArgs, { password: 'baru123' }); });
  await t('auth events reach the app and can be unsubscribed', async () => { const ev = []; const off = api.onAuth((e) => ev.push(e)); authCbs[0]('PASSWORD_RECOVERY', {}); assert.deepStrictEqual(ev, ['PASSWORD_RECOVERY']); off(); assert.strictEqual(authCbs.length, 0); });
  console.log('\n' + n + ' adapter tests ' + (process.exitCode ? 'WITH FAILURES' : 'passed'));
})();
