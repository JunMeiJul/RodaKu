/* RodaKu core logic: pure functions (no DOM, no network). Tested in tests/lib.test.js */
(function (root) {
  'use strict';
  const RK = (root.RK = root.RK || {});
  const MONTHS = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];

  // ---------- numbers ----------
  const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const fmtInt = (n) => nf.format(Math.round(Number(n) || 0));
  const fmtDec = (n, d = 1) => {
    const v = Number(n) || 0;
    return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: d }).format(v);
  };
  const fmtFix = (n, d = 1) => new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }).format(Number(n) || 0);
  const fmtRp = (n) => 'Rp ' + fmtInt(n);
  function fmtRpShort(n) {
    const v = Math.abs(Number(n) || 0), sign = n < 0 ? '-' : '';
    if (v >= 1e6) return sign + 'Rp ' + fmtDec(v / 1e6, 2) + ' jt';
    if (v >= 1e3) return sign + 'Rp ' + fmtInt(v / 1e3) + ' rb';
    return sign + 'Rp ' + fmtInt(v);
  }
  const parseNum = (s) => {
    const d = String(s == null ? '' : s).replace(/[^\d]/g, '');
    return d ? Number(d) : 0;
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const litersFor = (total, price) => (price > 0 && total > 0 ? Math.round((total / price) * 1000) / 1000 : 0);

  // ---------- dates (ISO yyyy-mm-dd, local) ----------
  const pad = (n) => String(n).padStart(2, '0');
  const toISO = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => toISO(new Date());
  const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const diffDays = (a, b) => Math.round((parseISO(a) - parseISO(b)) / 864e5); // a - b
  function addMonths(iso, m) {
    const d = parseISO(iso), day = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + m);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
    return toISO(d);
  }
  const fmtDate = (iso) => { const d = parseISO(iso); return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); };
  const fmtDateShort = (iso) => { const d = parseISO(iso); return d.getDate() + ' ' + MONTHS[d.getMonth()]; };
  const monthStart = (iso) => iso.slice(0, 8) + '01';

  // ---------- vehicle helpers ----------
  const activeVehicles = (vs) => vs.filter((v) => !v.archived);
  function currentOdometer(vehicle, data) {
    let m = Number(vehicle.odometer_start) || 0;
    for (const t of ['refuellings', 'services', 'expenses', 'incomes']) {
      for (const r of data[t] || []) if (r.vehicle_id === vehicle.id && r.odometer != null) m = Math.max(m, Number(r.odometer));
    }
    return m;
  }
  // Odometer must fit between neighbouring records (by date) of the same vehicle.
  function odometerBounds(vehicle, data, dateISO, ignore) {
    let lo = Number(vehicle.odometer_start) || 0, hi = Infinity;
    for (const t of ['refuellings', 'services', 'expenses', 'incomes']) {
      for (const r of data[t] || []) {
        if (r.vehicle_id !== vehicle.id || r.odometer == null || (ignore && r.id === ignore)) continue;
        if (r.occurred_on <= dateISO) lo = Math.max(lo, Number(r.odometer));
        else hi = Math.min(hi, Number(r.odometer));
      }
    }
    return { lo, hi };
  }
  function checkOdometer(vehicle, data, dateISO, odo, required) {
    if (odo == null || odo === 0) return required ? 'Isi odometer.' : null;
    const { lo, hi } = odometerBounds(vehicle, data, dateISO);
    if (odo < lo) return 'Odometer harus ' + fmtInt(lo) + ' km atau lebih (catatan sebelumnya).';
    if (odo > hi) return 'Odometer tidak boleh lebih dari ' + fmtInt(hi) + ' km (ada catatan setelah tanggal ini).';
    return null;
  }

  // ---------- fuel consumption ----------
  // Between two full-tank fill-ups, litres = fills after the first one up to and including the second.
  function consumptionSegments(fills) {
    const f = fills.slice().sort((a, b) => (a.odometer - b.odometer) || (a.occurred_on < b.occurred_on ? -1 : 1));
    const out = []; let base = null, acc = 0;
    for (const x of f) {
      if (!base) { if (x.full_tank) { base = x; acc = 0; } continue; }
      if (x.missed_previous) { base = x.full_tank ? x : null; acc = 0; continue; }
      acc += Number(x.liters);
      if (x.full_tank) {
        const km = Number(x.odometer) - Number(base.odometer);
        if (km > 0 && acc > 0) out.push({ id: x.id, date: x.occurred_on, odometer: Number(x.odometer), km, liters: acc, kmpl: km / acc });
        base = x; acc = 0;
      }
    }
    return out;
  }
  function avgKmpl(segs) {
    const km = segs.reduce((s, x) => s + x.km, 0), l = segs.reduce((s, x) => s + x.liters, 0);
    return l > 0 ? km / l : null;
  }

  // ---------- money totals ----------
  const inRange = (d, from, to) => d >= from && d <= to;
  function totalsFor(data, vid, from, to) {
    const sum = (rows, k) => rows.filter((r) => r.vehicle_id === vid && inRange(r.occurred_on, from, to)).reduce((s, r) => s + Number(r[k]), 0);
    const fuel = sum(data.refuellings || [], 'total'), service = sum(data.services || [], 'cost');
    const other = sum(data.expenses || [], 'amount'), income = sum(data.incomes || [], 'amount');
    return { fuel, service, other, income, expense: fuel + service + other };
  }
  function periodRange(period, todayISO, custom) {
    const t = todayISO || today();
    if (period === 'bulan') return { from: monthStart(t), to: t };
    if (period === 'enam') return { from: addMonths(monthStart(t), -5), to: t };
    if (period === 'tahun') return { from: t.slice(0, 4) + '-01-01', to: t };
    const c = custom || { from: monthStart(t), to: t };
    return { from: c.from, to: c.to };
  }
  function previousRange(r) {
    const len = diffDays(r.to, r.from) + 1;
    const to = toISO(new Date(parseISO(r.from).getTime() - 864e5));
    const from = toISO(new Date(parseISO(to).getTime() - (len - 1) * 864e5));
    return { from, to };
  }
  function costPerKm(vehicle, data, todayISO) {
    const t = todayISO || today(), from = toISO(new Date(parseISO(t).getTime() - 30 * 864e5));
    const spend = totalsFor(data, vehicle.id, from, t).expense;
    const cur = currentOdometer(vehicle, data);
    let base = Number(vehicle.odometer_start) || 0;
    for (const tb of ['refuellings', 'services', 'expenses', 'incomes'])
      for (const r of data[tb] || []) if (r.vehicle_id === vehicle.id && r.odometer != null && r.occurred_on < from) base = Math.max(base, Number(r.odometer));
    const km = cur - base;
    return km > 0 && spend > 0 ? spend / km : null;
  }

  // ---------- reminders ----------
  function reminderState(r, curOdo, todayISO) {
    const t = todayISO || today();
    const hasKm = r.due_odometer != null && r.trigger !== 'tanggal';
    const hasDate = r.due_on != null && r.trigger !== 'jarak';
    const kmLeft = hasKm ? Number(r.due_odometer) - curOdo : null;
    const daysLeft = hasDate ? diffDays(r.due_on, t) : null;
    const overdue = (kmLeft != null && kmLeft <= 0) || (daysLeft != null && daysLeft < 0);
    const soon = !overdue && ((kmLeft != null && kmLeft <= Number(r.remind_before_km)) || (daysLeft != null && daysLeft <= Number(r.remind_before_days)));
    const status = overdue ? 'terlambat' : soon ? 'segera' : 'aman';
    let label = 'Aman';
    if (overdue) label = daysLeft != null && daysLeft < 0 ? 'Terlambat ' + Math.abs(daysLeft) + ' hari' : 'Terlambat ' + fmtInt(Math.abs(kmLeft)) + ' km';
    else if (soon) label = kmLeft != null && kmLeft <= Number(r.remind_before_km) ? fmtInt(kmLeft) + ' km lagi' : daysLeft + ' hari lagi';
    let pk = 0, pd = 0;
    if (kmLeft != null) pk = clamp(100 * (1 - kmLeft / (Number(r.repeat_km) || 5000)), 0, 100);
    if (daysLeft != null) pd = clamp(100 * (1 - daysLeft / ((r.repeat_months ? r.repeat_months * 30 : 365))), 0, 100);
    const progress = overdue ? 100 : Math.max(pk, pd);
    const parts = [];
    if (r.due_odometer != null && r.trigger !== 'tanggal') parts.push('Target ' + fmtInt(r.due_odometer) + ' km');
    if (r.due_on != null && r.trigger !== 'jarak') parts.push((parts.length ? '' : 'Jatuh tempo ') + fmtDate(r.due_on));
    const detail = parts.join(' atau ');
    const rank = { terlambat: 0, segera: 1, aman: 2 }[status];
    const order = rank * 1e9 + Math.max(0, Math.min(kmLeft == null ? 1e8 : kmLeft, daysLeft == null ? 1e8 : daysLeft * 50));
    return { status, label, progress, detail, kmLeft, daysLeft, order };
  }
  function nextReminder(r, curOdo, todayISO) {
    const t = todayISO || today();
    const n = { ...r, id: undefined, done_at: null, created_at: undefined };
    if (r.repeat_km && r.due_odometer != null) n.due_odometer = Math.max(Number(r.due_odometer), curOdo) + Number(r.repeat_km);
    if (r.repeat_months && r.due_on) { let d = r.due_on; do { d = addMonths(d, Number(r.repeat_months)); } while (d <= t); n.due_on = d; }
    return n;
  }

  // ---------- transactions list ----------
  const BIAYA = { tol: 'Tol', parkir: 'Parkir', pajak: 'Pajak', asuransi: 'Asuransi', denda: 'Denda', lainnya: 'Lainnya' };
  const PEMASUKAN = { ongkos: 'Ongkos', sewa: 'Sewa', kirim: 'Kirim barang', lainnya: 'Lainnya' };
  function transactions(data, vid) {
    const L = [];
    for (const r of data.refuellings || []) if (r.vehicle_id === vid) L.push({ type: 'bbm', table: 'refuellings', id: r.id, date: r.occurred_on, created: r.created_at, odometer: r.odometer,
      title: 'Isi BBM ' + r.fuel_type + ' ' + fmtDec(r.liters, 1) + ' L', sub: [r.note, r.full_tank ? 'tangki penuh' : 'isi sebagian'].filter(Boolean).join(' · '), amount: -r.total, raw: r });
    for (const r of data.services || []) if (r.vehicle_id === vid) L.push({ type: 'servis', table: 'services', id: r.id, date: r.occurred_on, created: r.created_at, odometer: r.odometer,
      title: 'Servis: ' + r.kind, sub: r.note || '', amount: -r.cost, raw: r });
    for (const r of data.expenses || []) if (r.vehicle_id === vid) L.push({ type: 'biaya', table: 'expenses', id: r.id, date: r.occurred_on, created: r.created_at, odometer: r.odometer,
      title: BIAYA[r.kind] || r.kind, sub: r.note || '', amount: -r.amount, raw: r });
    for (const r of data.incomes || []) if (r.vehicle_id === vid) L.push({ type: 'pemasukan', table: 'incomes', id: r.id, date: r.occurred_on, created: r.created_at, odometer: r.odometer,
      title: 'Pemasukan: ' + (PEMASUKAN[r.kind] || r.kind).toLowerCase(), sub: r.note || '', amount: r.amount, raw: r });
    return L.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (a.created || '') < (b.created || '') ? 1 : -1));
  }
  const signedRp = (n) => (n < 0 ? '−' : '+') + fmtRpShort(Math.abs(n));

  Object.assign(RK, { MONTHS, fmtInt, fmtDec, fmtFix, fmtRp, fmtRpShort, parseNum, clamp, litersFor, pad, toISO, today, parseISO, diffDays, addMonths, fmtDate,
    fmtDateShort, monthStart, activeVehicles, currentOdometer, odometerBounds, checkOdometer, consumptionSegments, avgKmpl, totalsFor, periodRange,
    previousRange, costPerKm, reminderState, nextReminder, BIAYA, PEMASUKAN, transactions, signedRp });
  if (typeof module !== 'undefined' && module.exports) module.exports = RK;
})(typeof window !== 'undefined' ? window : globalThis);
