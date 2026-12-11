// Run: node tests/lib.test.js   (no dependencies)
const assert = require('assert');
global.window = global; global.localStorage = { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = String(v); } };
const RK = require('../js/lib.js'); require('../js/data.js');
let n = 0; const t = (name, fn) => { try { fn(); n++; console.log('  ok  ' + name); } catch (e) { console.error('  FAIL ' + name + '\n       ' + e.message); process.exitCode = 1; } };
const fill = (o, l, full = true, extra = {}) => ({ id: 'f' + o, vehicle_id: 'v', occurred_on: '2026-12-01', odometer: o, liters: l, full_tank: full, missed_previous: false, ...extra });

t('liters = total / price, 3 decimals', () => { assert.strictEqual(RK.litersFor(486000, 15000), 32.4); assert.strictEqual(RK.litersFor(100000, 15000), 6.667); assert.strictEqual(RK.litersFor(0, 15000), 0); assert.strictEqual(RK.litersFor(1000, 0), 0); });
t('number parsing and formatting (Indonesian)', () => { assert.strictEqual(RK.parseNum('1.100.000'), 1100000); assert.strictEqual(RK.parseNum(''), 0); assert.strictEqual(RK.fmtInt(1100000), '1.100.000'); assert.strictEqual(RK.fmtRp(486000), 'Rp 486.000');
  assert.strictEqual(RK.fmtRpShort(1284000), 'Rp 1,28 jt'); assert.strictEqual(RK.fmtRpShort(486000), 'Rp 486 rb'); assert.strictEqual(RK.fmtFix(12, 1), '12,0'); });
t('addMonths clamps to month end', () => { assert.strictEqual(RK.addMonths('2026-01-31', 1), '2026-02-28'); assert.strictEqual(RK.addMonths('2026-11-30', 3), '2027-02-28'); assert.strictEqual(RK.addMonths('2026-12-15', 12), '2027-12-15'); });
t('consumption: full to full', () => { const s = RK.consumptionSegments([fill(1000, 40), fill(1480, 40)]); assert.strictEqual(s.length, 1); assert.strictEqual(Math.round(s[0].kmpl * 10) / 10, 12); });
t('consumption: partial fill between two full ones adds up', () => { const s = RK.consumptionSegments([fill(1000, 40), fill(1200, 20, false), fill(1400, 20)]); assert.strictEqual(s.length, 1); assert.strictEqual(s[0].liters, 40); assert.strictEqual(s[0].km, 400); });
t('consumption: a missed fill-up skips that segment', () => { const s = RK.consumptionSegments([fill(1000, 40), fill(1500, 40, true, { missed_previous: true }), fill(2000, 40)]); assert.strictEqual(s.length, 1); assert.strictEqual(s[0].km, 500); });
t('consumption: first fill must be full; needs two', () => { assert.strictEqual(RK.consumptionSegments([fill(1000, 20, false), fill(1400, 40)]).length, 0); assert.strictEqual(RK.consumptionSegments([fill(1000, 40)]).length, 0); });
t('consumption: odometer going backwards or equal gives no segment', () => { assert.strictEqual(RK.consumptionSegments([fill(1000, 40), fill(1000, 40)]).length, 0); });
t('average is weighted by distance', () => { const a = RK.avgKmpl([{ km: 100, liters: 10 }, { km: 300, liters: 20 }]); assert.ok(Math.abs(a - 400 / 30) < 1e-9); assert.strictEqual(RK.avgKmpl([]), null); });
const rem = (o) => ({ trigger: 'jarak', due_odometer: null, due_on: null, repeat_km: null, repeat_months: null, remind_before_km: 500, remind_before_days: 14, ...o });
t('reminder by distance: soon / overdue / ok', () => {
  assert.deepStrictEqual([RK.reminderState(rem({ due_odometer: 84660 }), 84210, '2026-12-07').status, RK.reminderState(rem({ due_odometer: 84660 }), 84210, '2026-12-07').label], ['segera', '450 km lagi']);
  assert.strictEqual(RK.reminderState(rem({ due_odometer: 84660 }), 84700, '2026-12-07').label, 'Terlambat 40 km');
  assert.strictEqual(RK.reminderState(rem({ due_odometer: 90000 }), 84210, '2026-12-07').status, 'aman'); });
t('reminder by date: overdue days / soon / ok', () => {
  assert.strictEqual(RK.reminderState(rem({ trigger: 'tanggal', due_on: '2026-12-04' }), 0, '2026-12-07').label, 'Terlambat 3 hari');
  assert.strictEqual(RK.reminderState(rem({ trigger: 'tanggal', due_on: '2026-12-10' }), 0, '2026-12-07').label, '3 hari lagi');
  assert.strictEqual(RK.reminderState(rem({ trigger: 'tanggal', due_on: '2027-06-30' }), 0, '2026-12-07').status, 'aman'); });
t('reminder "keduanya" is overdue when either side is overdue', () => { assert.strictEqual(RK.reminderState(rem({ trigger: 'keduanya', due_odometer: 90000, due_on: '2026-12-01' }), 84210, '2026-12-07').status, 'terlambat'); });
t('reminder sorting puts overdue first', () => { const a = RK.reminderState(rem({ due_odometer: 90000 }), 84210, '2026-12-07'), b = RK.reminderState(rem({ due_odometer: 84000 }), 84210, '2026-12-07'); assert.ok(b.order < a.order); });
t('next reminder repeats from the later of due and current', () => {
  assert.strictEqual(RK.nextReminder(rem({ due_odometer: 84660, repeat_km: 5000 }), 84700, '2026-12-07').due_odometer, 89700);
  assert.strictEqual(RK.nextReminder(rem({ trigger: 'tanggal', due_on: '2026-12-04', repeat_months: 12 }), 0, '2026-12-07').due_on, '2027-12-04'); });
const V = { id: 'v', odometer_start: 80000 };
const D = { refuellings: [{ id: 'a', vehicle_id: 'v', occurred_on: '2026-11-01', odometer: 83000 }, { id: 'b', vehicle_id: 'v', occurred_on: '2026-12-01', odometer: 84000 }], services: [], expenses: [], incomes: [] };
t('odometer must fit between neighbouring records by date', () => {
  assert.strictEqual(RK.currentOdometer(V, D), 84000);
  assert.ok(/84\.000/.test(RK.checkOdometer(V, D, '2026-12-05', 83500, true)));
  assert.strictEqual(RK.checkOdometer(V, D, '2026-12-05', 84000, true), null);
  assert.ok(RK.checkOdometer(V, D, '2026-11-15', 84100, true) !== null);
  assert.strictEqual(RK.checkOdometer(V, D, '2026-11-15', 83500, true), null);
  assert.strictEqual(RK.checkOdometer(V, D, '2026-12-05', null, false), null);
  assert.strictEqual(RK.checkOdometer(V, D, '2026-12-05', null, true), 'Isi odometer.'); });
t('totals and period ranges', () => {
  const d = { refuellings: [{ vehicle_id: 'v', occurred_on: '2026-12-02', total: 486000 }], services: [{ vehicle_id: 'v', occurred_on: '2026-11-21', cost: 650000 }], expenses: [{ vehicle_id: 'v', occurred_on: '2026-12-01', amount: 24000 }], incomes: [{ vehicle_id: 'v', occurred_on: '2026-12-02', amount: 350000 }] };
  assert.deepStrictEqual(RK.totalsFor(d, 'v', '2026-12-01', '2026-12-07'), { fuel: 486000, service: 0, other: 24000, income: 350000, expense: 510000 });
  assert.deepStrictEqual(RK.periodRange('bulan', '2026-12-07'), { from: '2026-12-01', to: '2026-12-07' });
  assert.deepStrictEqual(RK.periodRange('enam', '2026-12-07'), { from: '2026-07-01', to: '2026-12-07' });
  assert.deepStrictEqual(RK.periodRange('tahun', '2026-12-07'), { from: '2026-01-01', to: '2026-12-07' });
  assert.deepStrictEqual(RK.previousRange({ from: '2026-12-01', to: '2026-12-07' }), { from: '2026-11-24', to: '2026-11-30' }); });
t('transactions are sorted newest first and signed', () => {
  const d = { refuellings: [{ id: '1', vehicle_id: 'v', occurred_on: '2026-12-02', total: 486000, liters: 32.4, fuel_type: 'Pertamax', full_tank: true, created_at: 'a' }], services: [{ id: '2', vehicle_id: 'v', occurred_on: '2026-11-21', cost: 650000, kind: 'Rem', created_at: 'a' }],
    expenses: [], incomes: [{ id: '3', vehicle_id: 'v', occurred_on: '2026-12-03', kind: 'ongkos', amount: 350000, created_at: 'a' }] };
  const L = RK.transactions(d, 'v'); assert.deepStrictEqual(L.map((x) => x.id), ['3', '1', '2']); assert.strictEqual(L[0].amount, 350000); assert.strictEqual(L[1].amount, -486000); assert.strictEqual(RK.signedRp(-486000), '−Rp 486 rb'); });

(async () => {
  const mk = () => { global.localStorage._d = {}; return RK.makeData({ mode: 'demo' }); };
  const seq = async (name, fn) => { try { await fn(); n++; console.log('  ok  ' + name); } catch (e) { console.error('  FAIL ' + name + '\n       ' + e.message); process.exitCode = 1; } };
  await seq('demo data layer: max 5 active vehicles, archive frees a slot', async () => {
    const api = mk(); let d = await api.loadAll(); assert.strictEqual(d.vehicles.length, 3);
    await api.insert('vehicles', { kind: 'mobil', name: 'A', plate: null, odometer_start: 0 }); await api.insert('vehicles', { kind: 'motor', name: 'B', plate: null, odometer_start: 0 });
    await assert.rejects(api.insert('vehicles', { kind: 'mobil', name: 'C', plate: null, odometer_start: 0 }), /Batas 5/);
    d = await api.loadAll(); await api.update('vehicles', d.vehicles[0].id, { archived: true }); await api.insert('vehicles', { kind: 'mobil', name: 'C', plate: null, odometer_start: 0 }); });
  await seq('demo data layer: duplicate plate rejected (case-insensitive)', async () => { const api = mk(); await assert.rejects(api.insert('vehicles', { kind: 'mobil', name: 'X', plate: 'b 1234 abc', odometer_start: 0 }), /Plat nomor/); });
  await seq('demo data layer: deleting a vehicle removes its records', async () => {
    const api = mk(); let d = await api.loadAll(); const av = d.vehicles[0]; assert.ok(d.refuellings.some((r) => r.vehicle_id === av.id));
    await api.remove('vehicles', av.id); d = await api.loadAll(); assert.ok(!d.refuellings.some((r) => r.vehicle_id === av.id)); assert.ok(!d.reminders.some((r) => r.vehicle_id === av.id)); });
  await seq('demo seed: 7 full fills give consumption between 10.9 and 12.1 km/L, odometer 84.210', async () => {
    const d = await mk().loadAll(), v = d.vehicles[0], s = RK.consumptionSegments(d.refuellings.filter((r) => r.vehicle_id === v.id));
    assert.strictEqual(s.length, 7); assert.ok(s.every((x) => x.kmpl > 10.8 && x.kmpl < 12.2)); assert.strictEqual(RK.currentOdometer(v, d), 84210); });
  console.log('\n' + n + ' tests ' + (process.exitCode ? 'WITH FAILURES' : 'passed'));
})();
