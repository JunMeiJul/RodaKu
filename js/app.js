/* Controller: state, routing, events, saving. */
(function () {
  'use strict';
  const RK = window.RK, U = RK.ui, cfg = window.RK_CONFIG || { mode: 'demo' };
  const $app = document.getElementById('app'), $toast = document.getElementById('toast');
  const empty = () => ({ vehicles: [], prices: [], refuellings: [], expenses: [], services: [], incomes: [], reminders: [] });
  const store = { get: (k) => { try { return window.localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { window.localStorage.setItem(k, v); } catch (e) { /* ignore */ } } };
  const t0 = RK.today();
  const S = { data: empty(), user: null, vehicleId: store.get('rk_active'), period: 'enam', custom: { from: RK.monthStart(t0), to: t0 }, laporanTab: 'ringkasan', tx: { q: '', filter: 'semua', limit: 40 },
    sheet: null, menu: false, F: { errors: {}, prices: {} }, formKind: null, busy: false, loaded: false, loadError: '', recovery: false, live: 'off', backTo: '#/beranda', login: { mode: 'signin', email: '', error: '', msg: '' } };
  let api, lastRoute = null, toastTimer = null, deferredPrompt = null;
  S.installDismissed = store.get('rk_install_dismissed') === '1'; S.installed = false; S.showInstall = false; S.notStandalone = true;
  const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = () => (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  function installFlags() {
    S.notStandalone = !isStandalone() && !S.installed;
    S.showInstall = S.notStandalone && !S.installDismissed && !!(deferredPrompt || cfg.mode === 'demo' || navigator.maxTouchPoints > 0);
  }
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; if (S.loaded) render(); }); // Chrome on Android: keep the event so our own button can open the install dialog
  window.addEventListener('appinstalled', () => { deferredPrompt = null; S.installed = true; render(); toast('RodaKu terpasang di layar utama'); });

  // ---------- small helpers ----------
  const route = () => (location.hash.replace(/^#\/?/, '') || 'beranda').split('/');
  // Navigation model (so the phone's Back button behaves like a normal app):
  //  - the 4 tabs are one level: switching between them REPLACES the history entry, it never stacks up
  //  - Beranda is the base: Back from any tab goes to Beranda, Back again leaves the app
  //  - forms and the Harga BBM screen are pushed on top of where they were opened and popped when you finish or cancel
  const TABS = ['beranda', 'pengingat', 'laporan', 'pengaturan'];
  const parts = (h) => String(h).replace(/^#\/?/, '').split('/');
  const isTab = (h) => { const x = parts(h); return x.length === 1 && TABS.includes(x[0]); };
  const isChild = (h) => /^#\/(tambah\/|pengaturan\/harga)/.test(h);
  function navTab(h) {
    S.menu = false; S.sheet = null;
    const to = parts(h)[0], cur = route(), st = history.state || {};
    if (cur.length === 1 && cur[0] === to) { window.scrollTo(0, 0); return render(); }
    if (to === 'beranda') { if (st.rkBelowHome) { history.back(); return; } history.replaceState({ rkLevel: 0 }, '', '#/beranda'); return render(); }
    if (cur.length === 1 && cur[0] === 'beranda') history.pushState({ rkLevel: 1, rkBelowHome: true }, '', '#/' + to); // first step away from Beranda: keep Beranda underneath
    else history.replaceState({ rkLevel: 1, rkBelowHome: !!st.rkBelowHome }, '', '#/' + to);
    render();
  }
  function go(h) {
    if (isTab(h)) return navTab(h);
    if (isChild(h) && !isChild(location.hash)) S.childPushed = true;
    if (location.hash === h) render(); else location.hash = h;
  }
  function leave(h) { if (S.childPushed) { S.childPushed = false; history.back(); } else location.replace(h); } // finish or cancel a pushed screen
  function toast(msg, err) { S.toast = { msg, err }; $toast.innerHTML = U.toastEl(S); clearTimeout(toastTimer); toastTimer = setTimeout(() => { S.toast = null; $toast.innerHTML = ''; }, err ? 5000 : 3000); }
  const put = (key, row) => { const L = S.data[key], i = L.findIndex((x) => x.id === row.id); if (i >= 0) L[i] = row; else L.push(row); return row; };
  const veh = () => U.vehicle(S);
  const cur = () => RK.currentOdometer(veh(), S.data);
  const priceOf = (n) => { const p = S.data.prices.find((x) => x.fuel_type === n); return p ? p.price : 0; };
  async function run(fn, okMsg) {
    S.busy = true; render();
    try { await fn(); if (okMsg) toast(okMsg); return true; } catch (e) { toast(e.message || 'Terjadi kesalahan.', true); return false; } finally { S.busy = false; render(); }
  }

  // ---------- forms ----------
  const SVC_REM = { 'Ganti oli': 'Ganti oli', Rem: 'Rem', Ban: 'Ban', Aki: 'Aki', Berkala: 'Servis', Lainnya: 'Lainnya' };
  const SVC_TITLE = { 'Ganti oli': 'Ganti oli mesin', Rem: 'Servis rem', Ban: 'Rotasi / ganti ban', Aki: 'Cek aki', Berkala: 'Servis berkala', Lainnya: 'Servis lainnya' };
  function initForm(kind) {
    const t = RK.today(), v = veh(), F = { errors: {}, date: t, note: '', odometer: null, amount: 0, prices: {} };
    if (kind === 'bbm') { const last = S.data.refuellings.filter((r) => r.vehicle_id === v.id).sort((a, b) => (a.occurred_on < b.occurred_on ? 1 : -1))[0];
      Object.assign(F, { fuel: last && priceOf(last.fuel_type) ? last.fuel_type : S.data.prices.some((p) => p.fuel_type === 'Pertamax') ? 'Pertamax' : (S.data.prices[0] || {}).fuel_type, full: true, missed: false, liters: 0, submit: 'Simpan isian', dateLabel: 'Tanggal pembelian' }); F.price = priceOf(F.fuel); }
    else if (kind === 'biaya') Object.assign(F, { kind: 'tol', submit: 'Simpan biaya' });
    else if (kind === 'servis') Object.assign(F, { kind: 'Ganti oli', remind: true, repKm: 5000, repMonths: 0, submit: 'Simpan servis' });
    else if (kind === 'pemasukan') Object.assign(F, { kind: 'ongkos', submit: 'Simpan pemasukan' });
    else if (kind === 'pengingat') { const d = U.RKINDS['Ganti oli']; Object.assign(F, { kind: 'Ganti oli', title: d[0], trigger: 'jarak', dueOdo: cur() + d[2], dueOn: RK.addMonths(t, d[3]), repeat: true, repKm: d[2], repMonths: d[3], beforeKm: 500, beforeDays: 14, submit: 'Simpan pengingat' }); }
    else if (kind === 'kendaraan') Object.assign(F, { kind: 'mobil', name: '', plate: '', odometer: null, tax: '', submit: 'Simpan kendaraan' });
    S.F = F; derive();
  }
  function derive() {
    const F = S.F;
    if (S.formKind === 'bbm') {
      F.liters = RK.litersFor(F.amount, F.price);
      F.chip = F.amount && F.price ? '= ' + RK.fmtDec(F.liters, 2) + ' L × Rp ' + RK.fmtInt(F.price) + ' / L' : F.price ? 'Harga ' + F.fuel + ': Rp ' + RK.fmtInt(F.price) + ' / L' : 'Atur harga BBM di Pengaturan';
    }
  }
  function liveUpdate() {
    const F = S.F, set = (id, v) => { const el = document.getElementById(id); if (el) { if ('value' in el) el.value = v; else el.textContent = v; } };
    derive();
    if (S.formKind === 'bbm') { set('f-liters', F.liters ? RK.fmtDec(F.liters, 2) : ''); set('f-chip', F.chip); }
    if (S.formKind === 'servis') { const odo = F.odometer || 0; set('f-next', (F.repKm ? 'Berikutnya: ' + RK.fmtInt(odo + F.repKm) + ' km' : '') + (F.repKm && F.repMonths ? ' atau ' : '') + (F.repMonths ? RK.fmtDate(RK.addMonths(F.date, F.repMonths)) : '')); }
    if (S.formKind === 'pengingat') set('f-due-odo-h', 'Sekarang ' + RK.fmtInt(cur()) + ' km' + (F.dueOdo ? ', sisa ' + RK.fmtInt(Math.max(0, F.dueOdo - cur())) + ' km' : ''));
  }
  function pick(k, v) {
    const F = S.F; F[k] = v; delete F.errors[k];
    if (S.formKind === 'bbm' && k === 'fuel') { F.price = priceOf(v); derive(); }
    if (S.formKind === 'pengingat' && k === 'kind') { const d = U.RKINDS[v], prev = U.RKINDS[F._prevKind || 'Ganti oli'];
      if (!F.title || F.title === prev[0]) F.title = d[0]; F.trigger = d[1]; F.repKm = d[2] || F.repKm; F.repMonths = d[3]; F.dueOdo = cur() + (d[2] || 5000); F.dueOn = RK.addMonths(RK.today(), d[3] || 12); F.repeat = true; F._prevKind = v; }
    render();
  }
  const back = () => leave(S.backTo || '#/beranda');
  function firstError() { const el = $app.querySelector('[aria-invalid="true"]'); if (el) el.focus(); }

  async function save() {
    const F = S.F, k = S.formKind, v = veh(), E = (F.errors = {}), t = RK.today();
    const needAmount = () => { if (!F.amount) E.amount = 'Isi jumlahnya.'; };
    const checkDate = () => { if (!F.date) E.date = 'Isi tanggal.'; else if (F.date > t) E.date = 'Tanggal tidak boleh di masa depan.'; };
    if (k === 'kendaraan') {
      const name = (F.name || '').trim(), plate = (F.plate || '').trim().replace(/\s+/g, ' ').toUpperCase();
      if (!name) E.name = 'Isi nama kendaraan.';
      if (F.odometer == null) E.odometer = 'Isi odometer saat ini.';
      if (plate && S.data.vehicles.some((x) => x.plate && x.plate.trim().toUpperCase() === plate)) E.plate = 'Plat nomor ini sudah dipakai kendaraan lain.';
      if (RK.activeVehicles(S.data.vehicles).length >= 5) E.name = 'Batas 5 kendaraan aktif tercapai.';
      if (Object.keys(E).length) { render(); return firstError(); }
      return void (await run(async () => {
        const nv = put('vehicles', await api.insert('vehicles', { kind: F.kind, name, plate: plate || null, odometer_start: F.odometer, tax_due_on: F.tax || null }));
        if (F.tax) put('reminders', await api.insert('reminders', { vehicle_id: nv.id, title: 'Pajak tahunan', kind: 'Pajak', trigger: 'tanggal', due_on: F.tax, repeat_months: 12, remind_before_km: 500, remind_before_days: 14 }));
        S.vehicleId = nv.id; store.set('rk_active', nv.id); S.childPushed = false; location.replace('#/beranda');
      }, 'Kendaraan ditambahkan'));
    }
    if (k === 'pengingat') {
      const hasKm = F.trigger !== 'tanggal', hasDate = F.trigger !== 'jarak';
      if (!(F.title || '').trim()) E.title = 'Isi nama pengingat.';
      if (hasKm && !F.dueOdo) E.dueOdo = 'Isi target odometer.';
      if (hasDate && !F.dueOn) E.dueOn = 'Isi tanggal jatuh tempo.';
      if (Object.keys(E).length) { render(); return firstError(); }
      return void (await run(async () => {
        put('reminders', await api.insert('reminders', { vehicle_id: v.id, title: F.title.trim(), kind: F.kind, trigger: F.trigger, due_odometer: hasKm ? F.dueOdo : null, due_on: hasDate ? F.dueOn : null,
          repeat_km: F.repeat && hasKm && F.repKm ? F.repKm : null, repeat_months: F.repeat && hasDate && F.repMonths ? F.repMonths : null, remind_before_km: F.beforeKm || 0, remind_before_days: F.beforeDays || 0 }));
        back();
      }, 'Pengingat ditambahkan'));
    }
    checkDate(); needAmount();
    if (k === 'bbm') {
      if (!F.price) E.amount = 'Harga ' + F.fuel + ' belum diatur. Atur di Pengaturan.';
      else if (!RK.litersFor(F.amount, F.price) && F.amount) E.amount = 'Jumlah terlalu kecil.';
      const m = RK.checkOdometer(v, S.data, F.date, F.odometer, true); if (m) E.odometer = m;
    } else if (k === 'servis') {
      const m = RK.checkOdometer(v, S.data, F.date, F.odometer, true); if (m) E.odometer = m;
      if (F.remind && !F.repKm && !F.repMonths) E.remind = 'Isi ulangi tiap berapa km atau bulan, atau matikan pengingat.';
    } else { const m = RK.checkOdometer(v, S.data, F.date, F.odometer, false); if (m) E.odometer = m; }
    if (Object.keys(E).length) { render(); return firstError(); }
    const note = (F.note || '').trim() || null;
    await run(async () => {
      if (k === 'bbm') put('refuellings', await api.insert('refuellings', { vehicle_id: v.id, occurred_on: F.date, odometer: F.odometer, fuel_type: F.fuel, liters: F.liters, price_per_liter: F.price, total: F.amount, full_tank: F.full, missed_previous: F.missed, note }));
      else if (k === 'biaya') put('expenses', await api.insert('expenses', { vehicle_id: v.id, occurred_on: F.date, kind: F.kind, amount: F.amount, odometer: F.odometer || null, note }));
      else if (k === 'pemasukan') put('incomes', await api.insert('incomes', { vehicle_id: v.id, occurred_on: F.date, kind: F.kind, amount: F.amount, odometer: F.odometer || null, note }));
      else if (k === 'servis') {
        put('services', await api.insert('services', { vehicle_id: v.id, occurred_on: F.date, kind: F.kind, cost: F.amount, odometer: F.odometer, note }));
        const rk = SVC_REM[F.kind];
        for (const r of S.data.reminders.filter((x) => x.vehicle_id === v.id && !x.done_at && x.kind === rk)) { Object.assign(r, await api.update('reminders', r.id, { done_at: new Date().toISOString() })); }
        if (F.remind) {
          const km = F.repKm || null, mo = F.repMonths || null;
          put('reminders', await api.insert('reminders', { vehicle_id: v.id, title: SVC_TITLE[F.kind], kind: rk, trigger: km && mo ? 'keduanya' : km ? 'jarak' : 'tanggal', due_odometer: km ? F.odometer + km : null,
            due_on: mo ? RK.addMonths(F.date, mo) : null, repeat_km: km, repeat_months: mo, remind_before_km: 500, remind_before_days: 14 }));
        }
      }
      back();
    }, k === 'bbm' ? 'Isian BBM tersimpan' : k === 'servis' ? 'Servis tersimpan' : k === 'biaya' ? 'Biaya tersimpan' : 'Pemasukan tersimpan');
  }

  async function saveHarga() {
    const changes = Object.entries(S.F.prices).filter(([n, p]) => p > 0 && p !== priceOf(n));
    if (Object.entries(S.F.prices).some(([, p]) => !(p > 0))) return toast('Harga harus lebih dari 0.', true);
    if (!changes.length) return toast('Tidak ada perubahan harga.');
    await run(async () => { for (const [n, p] of changes) { const row = await api.setPrice(n, p); const i = S.data.prices.findIndex((x) => x.fuel_type === n); if (i >= 0) S.data.prices[i] = row; else S.data.prices.push(row); } S.F.prices = {}; leave('#/pengaturan'); }, 'Harga BBM diperbarui');
  }

  // ---------- sheets ----------
  const kv = (a, b) => `<div class="kv"><span>${a}</span><span>${U.esc(b)}</span></div>`;
  const confirmSheet = (title, text, act, args, label) => ({ type: 'confirm', title, text, act, args, label });
  function sheetHTML() {
    const sh = S.sheet; if (!sh) return '';
    if (sh.type === 'switch') return U.vehSwitch(S);
    if (sh.type === 'confirm') return U.sheet(sh.title, `<p class="muted" style="margin:0 0 8px;font-size:14px">${U.esc(sh.text)}</p><div style="display:flex;gap:10px"><button class="btn sec2" style="height:50px;font-size:15px" data-act="sheet-close">Batal</button><button class="btn danger" style="height:50px;font-size:15px" data-act="${sh.act}" ${sh.args || ''}>${sh.label}</button></div>`);
    if (sh.type === 'tx') { const x = RK.transactions(S.data, (veh() || {}).id).find((t) => t.id === sh.id); if (!x) return '';
      const r = x.raw; let rows = kv('Jenis', { bbm: 'Isi BBM', servis: 'Servis', biaya: 'Biaya', pemasukan: 'Pemasukan' }[x.type]) + kv('Tanggal', RK.fmtDate(x.date)) + kv('Jumlah', RK.fmtRp(Math.abs(x.amount)) + (x.amount > 0 ? ' (masuk)' : ''));
      if (x.type === 'bbm') rows += kv('BBM', r.fuel_type) + kv('Liter', RK.fmtDec(r.liters, 2) + ' L') + kv('Harga per liter', RK.fmtRp(r.price_per_liter)) + kv('Tangki', r.full_tank ? 'Penuh' : 'Sebagian') + (r.missed_previous ? kv('Isian sebelumnya', 'Ada yang tidak tercatat') : '');
      if (x.odometer != null) rows += kv('Odometer', RK.fmtInt(x.odometer) + ' km'); if (r.note) rows += kv('Catatan', r.note);
      return U.sheet(x.title, rows + U.optRow('tx-del', 'trash', 'Hapus catatan ini', `data-t="${x.table}" data-id="${x.id}"`, true)); }
    if (sh.type === 'rem') { const it = U.remList(S, veh()).find((x) => x.r.id === sh.id); if (!it) return '';
      return U.sheet(it.r.title, kv('Status', it.st.label) + kv('Jadwal', it.st.detail) + (it.r.repeat_km ? kv('Ulangi', 'tiap ' + RK.fmtInt(it.r.repeat_km) + ' km') : '') + (it.r.repeat_months ? kv('Ulangi', 'tiap ' + it.r.repeat_months + ' bulan') : '')
        + U.optRow('rem-done', 'done', 'Tandai selesai' + (it.r.repeat_km || it.r.repeat_months ? ' dan jadwalkan lagi' : ''), `data-id="${it.r.id}"`) + U.optRow('rem-del', 'trash', 'Hapus pengingat', `data-id="${it.r.id}"`, true)); }
    if (sh.type === 'veh') { const v = S.data.vehicles.find((x) => x.id === sh.id); if (!v) return '';
      return U.sheet(v.name, kv('Jenis', v.kind === 'motor' ? 'Motor' : 'Mobil') + kv('Plat nomor', v.plate || '-') + kv('Odometer', RK.fmtInt(RK.currentOdometer(v, S.data)) + ' km') + (v.tax_due_on ? kv('Pajak', RK.fmtDate(v.tax_due_on)) : '')
        + (!v.archived && (!veh() || veh().id !== v.id) ? U.optRow('veh-pick', 'check', 'Jadikan kendaraan yang dipakai', `data-id="${v.id}"`) : '') + U.optRow('veh-arch', 'archive', v.archived ? 'Aktifkan kembali' : 'Arsipkan', `data-id="${v.id}"`) + U.optRow('veh-del-ask', 'trash', 'Hapus kendaraan', `data-id="${v.id}"`, true)); }
    if (sh.type === 'acct') return U.sheet('Akun', kv('Email', (S.user || {}).email || '-') + kv('Sinkron langsung', S.live === 'SUBSCRIBED' ? 'Aktif' : S.live === 'off' ? 'Mati' : 'Menyambung…') + (api.mode === 'demo' ? '<p class="small muted">Mode demo: data contoh hanya tersimpan di browser ini. “Keluar” mengembalikan data contoh.</p>' : '') + U.optRow('signout', 'out', api.mode === 'demo' ? 'Reset data demo' : 'Keluar', '', true));
    if (sh.type === 'install') {
      const step = (n, t) => `<div class="step"><b>${n}</b><span>${t}</span></div>`;
      const android = '<h4>Android (Chrome)</h4>' + step(1, 'Ketuk menu <b style="display:inline;width:auto;color:inherit">⋮</b> di pojok kanan atas Chrome.') + step(2, 'Pilih <b style="display:inline;width:auto;color:inherit">Instal aplikasi</b> (atau <b style="display:inline;width:auto;color:inherit">Tambahkan ke layar utama</b>).') + step(3, 'Ketuk <b style="display:inline;width:auto;color:inherit">Instal</b>.');
      const ios = '<h4>iPhone (Safari)</h4>' + step(1, 'Buka RodaKu di <b style="display:inline;width:auto;color:inherit">Safari</b>, lalu ketuk tombol Bagikan (kotak dengan panah ke atas).') + step(2, 'Gulir dan pilih <b style="display:inline;width:auto;color:inherit">Tambah ke Layar Utama</b>.') + step(3, 'Ketuk <b style="display:inline;width:auto;color:inherit">Tambah</b>.');
      return U.sheet('Pasang RodaKu di layar utama', isIOS() ? ios + android : android + ios);
    }
    if (sh.type === 'about') return U.sheet('Tentang RodaKu', `<p style="margin:0;font-size:14px;line-height:21px">RodaKu v1.0. Catat isi BBM, biaya, servis, dan pemasukan kendaraanmu, lalu pantau konsumsi dan pengingat servis.</p><p class="small muted" style="margin:6px 0 0">${api.mode === 'demo' ? 'Mode demo: data contoh disimpan di browser ini saja.' : 'Datamu tersimpan di akun Supabase milikmu dan hanya bisa dilihat olehmu.'}</p>`);
    return '';
  }

  // ---------- render ----------
  function view(r) {
    if (S.recovery) return U.recovery(S);
    if (!S.user) return U.login(S);
    if (!S.loaded) return S.loadError ? `<div class="body" style="padding-top:60px"><div class="card empty" role="alert"><b style="color:var(--text)">Gagal memuat data</b><span>${U.esc(S.loadError)}</span><button class="btn" style="max-width:220px" data-act="reload">Coba lagi</button></div></div>` : '<div class="hero" style="min-height:200px"></div><div class="body"><div class="skel"></div><div class="skel"></div></div>';
    const [a, b] = r;
    if (a === 'tambah' && U.FORMS[b]) { if (!veh() && b !== 'kendaraan') return U.onboarding(S); if (S.formKind !== b) { S.formKind = b; initForm(b); } return U.FORMS[b](S); }
    if (a === 'pengaturan' && b === 'harga') return U.harga(S);
    if (a === 'pengingat') return U.pengingat(S);
    if (a === 'laporan') return S.laporanTab === 'transaksi' ? U.transaksi(S) : U.laporan(S);
    if (a === 'pengaturan') return U.pengaturan(S);
    return U.beranda(S);
  }
  function render() {
    installFlags();
    const r = route(), key = r.join('/'), ae = document.activeElement, keep = ae && ae.id && $app.contains(ae) ? { id: ae.id, s: ae.selectionStart, e: ae.selectionEnd } : null, y = window.scrollY;
    if (r[0] !== 'tambah') S.formKind = null;
    else if (lastRoute && lastRoute.split('/')[0] !== 'tambah') S.backTo = '#/' + lastRoute;
    $app.className = !S.user || S.recovery || r[0] === 'tambah' || (r[0] === 'pengaturan' && r[1] === 'harga') ? 'noTabs' : '';
    if (key === 'pengaturan/harga' && lastRoute !== key) S.F = { errors: {}, prices: {} };
    $app.innerHTML = view(r) + (S.menu ? U.menu() : '') + sheetHTML();
    const changed = key !== lastRoute; lastRoute = key;
    if (changed) { window.scrollTo(0, 0); const h = $app.querySelector('#pagetitle, h1[tabindex="-1"]'); if (h) h.focus({ preventScroll: true }); }
    else { window.scrollTo(0, y); if (keep) { const el = document.getElementById(keep.id); if (el) { el.focus({ preventScroll: true }); try { if (keep.s != null) el.setSelectionRange(keep.s, keep.e); } catch (x) { /* not a text input */ } } } }
    if (S.sheet || S.menu) { const f = $app.querySelector('.sheet button, .menu button'); if (f && !keep) f.focus({ preventScroll: true }); }
  }

  // ---------- live sync (Supabase Realtime) ----------
  let unsubLive = null, liveWasDown = false;
  const fixActive = () => { const act = RK.activeVehicles(S.data.vehicles); if (!act.some((v) => v.id === S.vehicleId)) S.vehicleId = act[0] ? act[0].id : null; };
  const softRender = () => { if (route()[0] !== 'tambah') render(); }; // never disturb a form that is being filled in
  async function refresh() { try { S.data = await api.loadAll(); fixActive(); softRender(); } catch (e) { /* keep showing what we have */ } }
  function onLive(ev) {
    if (ev.type === 'reload') return refresh();
    const D = S.data, { key, type, row, old } = ev;
    if (key === 'prices') { const name = (row && row.fuel_type) || (old && old.fuel_type); D.prices = D.prices.filter((p) => p.fuel_type !== name); if (type !== 'DELETE') D.prices.push(row); }
    else if (type === 'DELETE') {
      const id = old && old.id; D[key] = D[key].filter((x) => x.id !== id);
      if (key === 'vehicles') for (const t of ['refuellings', 'expenses', 'services', 'incomes', 'reminders']) D[t] = D[t].filter((x) => x.vehicle_id !== id);
    } else put(key, row); // own inserts echo back with the same id, so they replace instead of duplicating
    fixActive(); softRender();
  }
  function startLive() {
    if (unsubLive || !api.subscribe) return;
    unsubLive = api.subscribe(onLive, (st) => {
      const down = st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED'; S.live = st;
      if (st === 'SUBSCRIBED' && liveWasDown) refresh(); // catch up on anything missed while disconnected
      if (down) liveWasDown = true; else if (st === 'SUBSCRIBED') liveWasDown = false;
    });
  }
  function stopLive() { if (unsubLive) { unsubLive(); unsubLive = null; } S.live = 'off'; liveWasDown = false; }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.user && S.loaded && !S.recovery) refresh(); }); // phones pause background tabs
  function onAuthEvent(ev) {
    if (ev === 'PASSWORD_RECOVERY') { S.recovery = true; S.login.error = ''; render(); }
    else if (ev === 'SIGNED_OUT' && S.user) { stopLive(); S.user = null; S.data = empty(); S.loaded = false; S.vehicleId = null; location.replace('#/beranda'); render(); }
  }

  // ---------- data loading / auth ----------
  async function load() {
    S.loaded = false; S.loadError = ''; render();
    try { S.data = await api.loadAll(); const act = RK.activeVehicles(S.data.vehicles); if (!act.some((v) => v.id === S.vehicleId)) S.vehicleId = act[0] ? act[0].id : null; S.loaded = true; startLive(); }
    catch (e) {
      S.loadError = e.message || 'Terjadi kesalahan.';
      if (/JWT|expired|Sesi berakhir|not authenticated/i.test(S.loadError)) { S.user = null; S.login.error = 'Sesi berakhir. Silakan masuk lagi.'; } // back to the login screen
    }
    render();
  }
  async function afterLogin() { S.user = await api.session(); S.login.error = ''; location.replace('#/beranda'); await load(); }
  async function submitRecovery() {
    const p1 = document.getElementById('r-pass').value, p2 = document.getElementById('r-pass2').value, L = S.login; L.error = '';
    if (p1.length < 6) { L.error = 'Kata sandi minimal 6 karakter.'; return render(); }
    if (p1 !== p2) { L.error = 'Kedua kata sandi harus sama.'; return render(); }
    S.busy = true; render();
    try { await api.updatePassword(p1); S.busy = false; S.recovery = false; S.user = await api.session(); location.replace('#/beranda'); toast('Kata sandi diperbarui'); await load(); }
    catch (e) { S.busy = false; L.error = e.message; render(); }
  }
  async function submitLogin() {
    const email = document.getElementById('l-email').value.trim(), pwEl = document.getElementById('l-pass'), pw = pwEl ? pwEl.value : '', L = S.login, signup = L.mode === 'signup';
    L.email = email; L.error = ''; L.msg = '';
    if (!/^\S+@\S+\.\S+$/.test(email)) { L.error = 'Isi email yang valid.'; return render(); }
    if (L.mode === 'forgot') {
      S.busy = true; render();
      try { await api.resetPassword(email); L.msg = 'Jika email terdaftar, tautan untuk membuat kata sandi baru sudah dikirim. Cek kotak masuk emailmu.'; }
      catch (e) { L.error = e.message; }
      S.busy = false; return render();
    }
    if (pw.length < 6) { L.error = 'Kata sandi minimal 6 karakter.'; return render(); }
    S.busy = true; render();
    try {
      if (signup) { const r = await api.signUp(email, pw); if (r.needsConfirm) { L.mode = 'signin'; L.msg = 'Akun dibuat. Cek email untuk konfirmasi, lalu masuk.'; S.busy = false; return render(); } }
      else await api.signIn(email, pw);
      S.busy = false; await afterLogin();
    } catch (e) { S.busy = false; L.error = e.message; render(); }
  }

  // ---------- events ----------
  const intFields = { amount: 1, odometer: 1, repKm: 1, dueOdo: 1, beforeKm: 1, repMonths: 1, beforeDays: 1 };
  document.addEventListener('submit', (e) => { if (e.target.id === 'loginform') { e.preventDefault(); submitLogin(); } else if (e.target.id === 'recoveryform') { e.preventDefault(); submitRecovery(); } });
  document.addEventListener('click', async (e) => {
    const tab = e.target.closest('a[href^="#/"]');
    if (tab && isTab(tab.getAttribute('href')) && !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey) { e.preventDefault(); return navTab(tab.getAttribute('href')); }
    const el = e.target.closest('[data-act]'); if (!el) return;
    const act = el.dataset.act, d = el.dataset;
    if (act === 'sheet-close' && el.classList.contains('scrim') && e.target.closest('[data-stop]')) return; // click inside the sheet, not on the dark backdrop
    switch (act) {
      case 'go': S.menu = false; S.sheet = null; go(d.to); break;
      case 'menu-open': S.menu = true; render(); break;
      case 'menu-close': S.menu = false; render(); break;
      case 'sheet-close': S.sheet = null; render(); break;
      case 'cancel': back(); break;
      case 'up': leave(d.to); break;
      case 'reload': load(); break;
      case 'login-mode': S.login.mode = d.mode; S.login.error = ''; S.login.msg = ''; render(); break;
      case 'pick': pick(d.k, d.v); break;
      case 'period': S.period = d.p; S.tx.limit = 40; render(); break;
      case 'lap-tab': S.laporanTab = d.tab; render(); break;
      case 'txfilter': S.tx.filter = d.k; S.tx.limit = 40; render(); break;
      case 'tx-more': S.tx.limit += 40; render(); break;
      case 'tx-open': S.sheet = { type: 'tx', id: d.id }; render(); break;
      case 'tx-del': S.sheet = confirmSheet('Hapus catatan?', 'Catatan ini akan dihapus permanen dan tidak bisa dikembalikan.', 'tx-del-ok', `data-t="${d.t}" data-id="${d.id}"`, 'Hapus'); render(); break;
      case 'tx-del-ok': S.sheet = null; await run(async () => { await api.remove(d.t, d.id); S.data[d.t] = S.data[d.t].filter((x) => x.id !== d.id); }, 'Catatan dihapus'); break;
      case 'veh-switch': S.sheet = { type: 'switch' }; render(); break;
      case 'veh-pick': S.vehicleId = d.id; store.set('rk_active', d.id); S.sheet = null; S.tx.q = ''; render(); toast('Kendaraan diganti'); break;
      case 'veh-open': S.sheet = { type: 'veh', id: d.id }; render(); break;
      case 'veh-arch': { const v = S.data.vehicles.find((x) => x.id === d.id); S.sheet = null; await run(async () => { Object.assign(v, await api.update('vehicles', v.id, { archived: !v.archived })); if (v.archived && S.vehicleId === v.id) { const a = RK.activeVehicles(S.data.vehicles)[0]; S.vehicleId = a ? a.id : null; } }, v.archived ? 'Kendaraan diaktifkan' : 'Kendaraan diarsipkan'); break; }
      case 'veh-del-ask': S.sheet = confirmSheet('Hapus kendaraan?', 'Kendaraan beserta SEMUA catatan BBM, servis, biaya, pemasukan, dan pengingatnya akan dihapus permanen.', 'veh-del-ok', `data-id="${d.id}"`, 'Hapus semua'); render(); break;
      case 'veh-del-ok': S.sheet = null; await run(async () => { await api.remove('vehicles', d.id); S.data.vehicles = S.data.vehicles.filter((x) => x.id !== d.id); for (const t of ['refuellings', 'expenses', 'services', 'incomes', 'reminders']) S.data[t] = S.data[t].filter((x) => x.vehicle_id !== d.id); if (S.vehicleId === d.id) { const a = RK.activeVehicles(S.data.vehicles)[0]; S.vehicleId = a ? a.id : null; } }, 'Kendaraan dihapus'); break;
      case 'rem-open': S.sheet = { type: 'rem', id: d.id }; render(); break;
      case 'rem-done': { const r = S.data.reminders.find((x) => x.id === d.id), v = veh(); S.sheet = null; await run(async () => {
        Object.assign(r, await api.update('reminders', r.id, { done_at: new Date().toISOString() }));
        if (r.repeat_km || r.repeat_months) { const n = RK.nextReminder(r, RK.currentOdometer(v, S.data), RK.today()); put('reminders', await api.insert('reminders', { vehicle_id: n.vehicle_id, title: n.title, kind: n.kind, trigger: n.trigger, due_odometer: n.due_odometer, due_on: n.due_on, repeat_km: n.repeat_km, repeat_months: n.repeat_months, remind_before_km: n.remind_before_km, remind_before_days: n.remind_before_days })); }
      }, 'Pengingat selesai'); break; }
      case 'rem-del': S.sheet = confirmSheet('Hapus pengingat?', 'Pengingat ini akan dihapus.', 'rem-del-ok', `data-id="${d.id}"`, 'Hapus'); render(); break;
      case 'rem-del-ok': S.sheet = null; await run(async () => { await api.remove('reminders', d.id); S.data.reminders = S.data.reminders.filter((x) => x.id !== d.id); }, 'Pengingat dihapus'); break;
      case 'install':
        if (deferredPrompt) { const ev = deferredPrompt; deferredPrompt = null; ev.prompt(); try { const r = await ev.userChoice; if (r && r.outcome === 'accepted') toast('Memasang RodaKu…'); } catch (x) { /* dialog dismissed */ } render(); }
        else { S.sheet = { type: 'install' }; render(); }
        break;
      case 'install-dismiss': S.installDismissed = true; store.set('rk_install_dismissed', '1'); render(); break;
      case 'acct': S.sheet = { type: 'acct' }; render(); break;
      case 'about': S.sheet = { type: 'about' }; render(); break;
      case 'signout': S.sheet = null; stopLive(); await api.signOut(); if (api.mode === 'demo') { await load(); toast('Data demo direset'); } else { S.user = null; S.data = empty(); S.loaded = false; S.vehicleId = null; location.replace('#/beranda'); render(); } break;
      case 'save': save(); break;
      case 'save-harga': saveHarga(); break;
      default: break;
    }
  });
  document.addEventListener('input', (e) => {
    const el = e.target, f = el.dataset && el.dataset.f; if (!f) return;
    const F = S.F;
    if (f === 'txq') { S.tx.q = el.value; S.tx.limit = 40; return render(); }
    if (f === 'cfrom' || f === 'cto') return;
    if (f === 'price') { const n = RK.parseNum(el.value); F.prices[el.dataset.name] = n; el.value = n ? RK.fmtInt(n) : ''; return; }
    if (intFields[f]) {
      const digits = el.value.replace(/\D/g, ''), n = digits ? Number(digits) : null;
      F[f] = f === 'amount' ? n || 0 : n; delete F.errors[f];
      el.value = n == null ? '' : (f === 'amount' ? 'Rp ' : '') + (f === 'repMonths' || f === 'beforeDays' ? String(n) : RK.fmtInt(n)); liveUpdate(); return;
    }
    if (f === 'date' || f === 'dueOn' || f === 'tax') { F[f === 'dueOn' ? 'dueOn' : f] = el.value; liveUpdate(); return; }
    if (f in { note: 1, title: 1, name: 1, plate: 1 }) { F[f] = el.value; delete F.errors[f]; }
  });
  document.addEventListener('change', (e) => {
    const el = e.target, f = el.dataset && el.dataset.f; if (!f) return;
    const F = S.F;
    if (f === 'cfrom' || f === 'cto') { if (el.value) { S.custom[f === 'cfrom' ? 'from' : 'to'] = el.value; if (S.custom.from > S.custom.to) S.custom.to = S.custom.from; render(); } return; }
    if (f === 'date' || f === 'dueOn' || f === 'tax') { F[f] = el.value; delete F.errors[f]; derive(); render(); return; }
    if (el.type === 'checkbox') { F[f] = el.checked; render(); return; }
    if (f === 'vkind') { F.kind = el.value; render(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (S.sheet || S.menu)) { S.sheet = null; S.menu = false; render(); } });
  window.addEventListener('hashchange', () => { S.menu = false; S.sheet = null; if (!isChild(location.hash)) S.childPushed = false; render(); });

  // ---------- boot ----------
  (async function boot() {
    if (!history.state) history.replaceState({ rkLevel: route()[0] === 'beranda' ? 0 : 1, rkBelowHome: false }, '', location.hash || '#/beranda'); // a blank address counts as Beranda
    try { api = RK.makeData(cfg); }
    catch (e) { $app.innerHTML = `<div class="body" style="padding-top:60px"><div class="card empty" role="alert"><b style="color:var(--text)">Aplikasi tidak bisa dimulai</b><span>${U.esc(e.message)}</span></div></div>`; return; }
    if (api.onAuth) api.onAuth((ev) => setTimeout(() => onAuthEvent(ev), 0)); // defer: do not call the client from inside its own event
    try { S.user = await api.session(); } catch (e) { S.user = null; }
    await new Promise((r) => setTimeout(r, 0)); // let a deferred PASSWORD_RECOVERY event land before deciding what to show
    if (S.recovery) render(); else if (S.user) await load(); else render();
  })();
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && cfg.mode !== 'demo') {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* optional: app still works without it */ }); });
  }
  window.RK_APP = { S, render, go, api: () => api, onLive };
})();
