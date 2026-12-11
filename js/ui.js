/* Views: functions that take the app state and return HTML strings. No side effects. */
(function (root) {
  'use strict';
  const RK = (root.RK = root.RK || {});
  const { fmtInt, fmtDec, fmtRp, fmtRpShort, fmtDate, fmtDateShort } = RK;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const P = {
    home: '<path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>', bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    fuel: '<path d="M5 20V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v15M4 20h12M15 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V9l-3-3M7 8h6"/>',
    wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
    coin: '<circle cx="12" cy="12" r="9"/><text x="12" y="15.4" text-anchor="middle" font-size="9.5" font-weight="700" font-family="Inter,system-ui,sans-serif" fill="currentColor" stroke="none">Rp</text>',
    car: '<path d="M4 16v-3l2-5a2 2 0 0 1 1.9-1.3h8.2A2 2 0 0 1 18 8l2 5v3M3 16h18M7 16v3M17 16v3"/><circle cx="7.5" cy="13" r="1"/><circle cx="16.5" cy="13" r="1"/>',
    bike: '<circle cx="5.5" cy="16.5" r="3.5"/><circle cx="18.5" cy="16.5" r="3.5"/><path d="M5.5 16.5L9 9h5l4.5 7.5M14 9l-1.5-3H10M12.5 16.5H9"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>', gauge: '<path d="M3.5 17a9 9 0 1 1 17 0"/><path d="M12 16l4-5"/>',
    pin: '<path d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>', pen: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    chev: '<path d="M6 9l6 6 6-6"/>', chevr: '<path d="M9 6l6 6-6 6"/>', back: '<path d="M15 6l-6 6 6 6"/>', check: '<path d="M5 12l5 5L20 7"/>',
    plate: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M7 10h10M7 14h5"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h0"/>',
    park: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M9 17V7h4a3 3 0 0 1 0 6H9"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    install: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', done: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
    archive: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v10h14V9M10 13h4"/>', out: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>'
  };
  const ic = (n, s = 22, sw = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
  const mark = (s, main, acc) => `<svg width="${s}" height="${s}" viewBox="0 0 96 96" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M33.5 22V76" stroke="${main}" stroke-width="9"/><circle cx="51" cy="39" r="17.5" stroke="${main}" stroke-width="9"/><circle cx="51" cy="39" r="4.2" fill="${acc}" stroke="none"/><path d="M51 57L72 77" stroke="${acc}" stroke-width="9"/></svg>`;
  const blob = (type, icon, sm) => `<span class="blob ${sm ? 'sm ' : ''}c-${type}">${ic(icon, sm ? 18 : 22)}</span>`;
  const TYPEICON = { bbm: 'fuel', servis: 'wrench', biaya: 'receipt', pemasukan: 'coin' };

  // ---------- helpers on state ----------
  const vehicle = (S) => { const a = RK.activeVehicles(S.data.vehicles); return a.find((v) => v.id === S.vehicleId) || a[0] || null; };
  const vIcon = (v) => (v.kind === 'motor' ? 'bike' : 'car');
  const remList = (S, v) => S.data.reminders.filter((r) => r.vehicle_id === v.id && !r.done_at)
    .map((r) => ({ r, st: RK.reminderState(r, RK.currentOdometer(v, S.data), RK.today()) })).sort((a, b) => a.st.order - b.st.order);
  const tabs = (a) => `<nav class="tabs" aria-label="Menu utama">${[['beranda', 'Beranda', 'home'], ['pengingat', 'Pengingat', 'bell'], ['laporan', 'Laporan', 'chart'], ['pengaturan', 'Pengaturan', 'sliders']]
    .map(([k, l, i]) => `<a href="#/${k}"${a === k ? ' aria-current="page"' : ''}><span class="p">${ic(i, 22, a === k ? 2.2 : 2)}</span>${l}</a>`).join('')}</nav>`;
  const fab = () => `<button class="fab" data-act="menu-open" aria-label="Tambah catatan">${ic('plus', 28, 2.6)}</button>`;
  const heroTitle = (icon, title, sub) => `<div class="hero-row"><span class="iconbox" style="color:var(--lime)">${ic(icon, 22)}</span><h1 class="hero-title" tabindex="-1" style="margin:0">${esc(title)}</h1></div>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}`;
  const chipBtn = (label, on, attrs, plain) => `<button type="button" class="chip${on ? ' on' : ''}${plain ? ' plain' : ''}" aria-pressed="${on ? 'true' : 'false'}" ${attrs}>${on && !plain ? ic('check', 14, 3.2) : ''}${esc(label)}</button>`;

  // ---------- login / onboarding ----------
  function login(S) {
    const L = S.login, signup = L.mode === 'signup', forgot = L.mode === 'forgot';
    const title = forgot ? 'Lupa kata sandi' : signup ? 'Buat akun' : 'Masuk ke akunmu';
    const sub = forgot ? 'Masukkan email akunmu. Kami kirim tautan untuk membuat kata sandi baru.' : 'Catat BBM, biaya, dan servis kendaraanmu. Datamu hanya bisa dilihat olehmu.';
    return `<div class="login"><div class="hero"><div class="brand">${mark(56, '#fff', 'var(--lime)')}<b>Roda<span style="color:var(--lime)">Ku</span></b></div>
      <h1 style="margin:8px 0 0;font-size:20px" tabindex="-1">${title}</h1><div class="sub">${sub}</div></div>
      <div class="body">${forgot ? '' : `<div class="seg" role="group" aria-label="Pilih"><button type="button" class="${signup ? '' : 'on'}" aria-pressed="${!signup}" data-act="login-mode" data-mode="signin">Masuk</button><button type="button" class="${signup ? 'on' : ''}" aria-pressed="${signup}" data-act="login-mode" data-mode="signup">Daftar</button></div>`}
      <form id="loginform" class="card" style="display:flex;flex-direction:column;gap:14px;padding:16px" novalidate>
        <label class="field">Email<span class="box">${ic('user', 20)}<input id="l-email" type="email" autocomplete="email" inputmode="email" value="${esc(L.email)}" required></span></label>
        ${forgot ? '' : `<label class="field">Kata sandi<span class="box">${ic('lock', 20)}<input id="l-pass" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" required></span><span class="help">${signup ? 'Minimal 6 karakter.' : ''}</span></label>`}
        ${L.error ? `<div class="error" role="alert" style="color:var(--red-ink);font-weight:600;font-size:13px">${esc(L.error)}</div>` : ''}${L.msg ? `<div role="status" style="color:var(--accent-ink);font-weight:600;font-size:13px">${esc(L.msg)}</div>` : ''}
        <button class="btn" type="submit"${S.busy ? ' disabled' : ''}>${S.busy ? 'Memproses…' : forgot ? 'Kirim tautan reset' : signup ? 'Buat akun' : 'Masuk'}</button>
        ${forgot ? '<button type="button" class="link" data-act="login-mode" data-mode="signin" style="align-self:center">Kembali ke masuk</button>' : !signup ? '<button type="button" class="link" data-act="login-mode" data-mode="forgot" style="align-self:center">Lupa kata sandi?</button>' : ''}</form></div></div>`;
  }
  function recovery(S) {
    const L = S.login;
    return `<div class="login"><div class="hero"><div class="brand">${mark(56, '#fff', 'var(--lime)')}<b>Roda<span style="color:var(--lime)">Ku</span></b></div>
      <h1 style="margin:8px 0 0;font-size:20px" tabindex="-1">Buat kata sandi baru</h1><div class="sub">Pilih kata sandi baru untuk akunmu.</div></div>
      <div class="body"><form id="recoveryform" class="card" style="display:flex;flex-direction:column;gap:14px;padding:16px" novalidate>
        <label class="field">Kata sandi baru<span class="box">${ic('lock', 20)}<input id="r-pass" type="password" autocomplete="new-password" required></span><span class="help">Minimal 6 karakter.</span></label>
        <label class="field">Ulangi kata sandi baru<span class="box">${ic('lock', 20)}<input id="r-pass2" type="password" autocomplete="new-password" required></span></label>
        ${L.error ? `<div class="error" role="alert" style="color:var(--red-ink);font-weight:600;font-size:13px">${esc(L.error)}</div>` : ''}
        <button class="btn" type="submit"${S.busy ? ' disabled' : ''}>${S.busy ? 'Memproses…' : 'Simpan kata sandi baru'}</button></form></div></div>`;
  }
  function onboarding(S) {
    const has = S.data.vehicles.length;
    return `<div class="hero">${heroTitle('car', 'Selamat datang di RodaKu', 'Mulai dengan menambahkan kendaraanmu.')}</div>
      <div class="body"><div class="card empty"><span class="big">${ic('car', 30)}</span><b style="color:var(--text);font-size:16px">${has ? 'Semua kendaraan diarsipkan' : 'Belum ada kendaraan'}</b>
      <span>${has ? 'Aktifkan lagi satu kendaraan di Pengaturan, atau tambah yang baru.' : 'Tambahkan mobil atau motor pertamamu untuk mulai mencatat.'}</span>
      <button class="btn" style="max-width:280px" data-act="go" data-to="#/tambah/kendaraan">Tambah kendaraan</button></div></div>${tabs('pengaturan')}`;
  }

  // ---------- Beranda ----------
  function gauge(avg) {
    const f = avg ? RK.clamp(avg / 16, 0.02, 1) : 0, a = Math.PI * (1 - f), ex = 90 + 70 * Math.cos(a), ey = 90 - 70 * Math.sin(a);
    return `<svg width="190" height="120" viewBox="0 0 180 114" role="img" aria-label="${avg ? 'Konsumsi rata-rata ' + RK.fmtFix(avg, 1) + ' kilometer per liter' : 'Belum ada data konsumsi'}">
      <path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke="rgba(255,255,255,.2)" stroke-width="12" stroke-linecap="round"/>
      ${avg ? `<path d="M20 90 A70 70 0 0 1 ${ex.toFixed(1)} ${ey.toFixed(1)}" fill="none" stroke="#c8f169" stroke-width="12" stroke-linecap="round"/><circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="7" fill="#fff"/>` : ''}
      <text x="90" y="62" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-weight="700" font-size="34" fill="#fff">${avg ? RK.fmtFix(avg, 1) : '–'}</text>
      <text x="90" y="88" text-anchor="middle" font-size="12" fill="#e6f7f3">km/L rata-rata</text></svg>`;
  }
  function monthDelta(segs) {
    const t = RK.today(), cm = t.slice(0, 7), pm = RK.addMonths(RK.monthStart(t), -1).slice(0, 7);
    const a = RK.avgKmpl(segs.filter((s) => s.date.slice(0, 7) === cm)), b = RK.avgKmpl(segs.filter((s) => s.date.slice(0, 7) === pm));
    if (a == null || b == null) return segs.length ? 'dari ' + Math.min(5, segs.length) + ' isian penuh terakhir' : 'Catat 2 isian penuh';
    const d = a - b; return (d >= 0 ? '+' : '−') + fmtDec(Math.abs(d), 1) + ' vs bulan lalu';
  }
  function bars(segs) {
    const L = segs.slice(-6); if (!L.length) return `<div class="empty" style="padding:14px">Catat 2 isian BBM dengan tangki penuh untuk melihat efisiensi konsumsi.</div>`;
    const vals = L.map((s) => s.kmpl), lo = Math.min(...vals) - 1.5, hi = Math.max(...vals), w = 340 / 6;
    return `<svg viewBox="0 0 340 106" width="100%" role="img" aria-label="Konsumsi per isian: ${L.map((s) => RK.fmtFix(s.kmpl, 1)).join('; ')} km per liter">${L.map((s, i) => {
      const h = Math.round(12 + ((s.kmpl - lo) / (hi - lo || 1)) * 56), x = i * w + (w - 35) / 2, last = i === L.length - 1;
      return `<rect x="${x}" y="${82 - h}" width="35" height="${h}" rx="7" style="fill:var(${last ? '--bar-main' : '--bar-soft'})"/><text x="${x + 17.5}" y="${77 - h}" text-anchor="middle" font-size="12" font-weight="${last ? 700 : 500}" class="ct">${RK.fmtFix(s.kmpl, 1)}</text><text x="${x + 17.5}" y="100" text-anchor="middle" font-size="12" class="cm">${fmtDateShort(s.date)}</text>`;
    }).join('')}</svg>`;
  }
  const remCard = (it, big) => `<button class="rem${big ? ' big' : ''}" data-act="rem-open" data-id="${it.r.id}"><span class="top">${blob(it.st.status === 'terlambat' ? 'red' : it.st.status === 'segera' ? 'servis' : 'bbm', it.r.kind === 'Pajak' ? 'receipt' : 'wrench', !big)}
    <span class="grow" style="flex:1;min-width:0"><b style="display:block;font-size:${big ? 15 : 14}px">${esc(it.r.title)}</b><span class="small muted" style="display:block">${esc(it.st.detail)}${big && (it.r.repeat_km || it.r.repeat_months) ? ' · berulang' : ''}</span></span>
    <span class="badge b-${it.st.status}">${esc(it.st.label)}</span></span><span class="bar"><i class="f-${it.st.status}" style="width:${Math.max(4, Math.round(it.st.progress))}%"></i></span></button>`;

  const installBanner = () => `<section class="banner" aria-label="Pasang aplikasi"><span class="bicon">${mark(30, '#fff', 'var(--lime)')}</span><div class="grow"><b>Pasang RodaKu di layar utama</b><span class="small">Buka lebih cepat, seperti aplikasi biasa.</span></div><button class="bbtn" data-act="install">Pasang</button><button class="bclose" data-act="install-dismiss" aria-label="Tutup ajakan memasang aplikasi">${ic('x', 18, 2.4)}</button></section>`;
  function beranda(S) {
    const v = vehicle(S); if (!v) return onboarding(S);
    const D = S.data, fills = D.refuellings.filter((r) => r.vehicle_id === v.id), segs = RK.consumptionSegments(fills), avg = RK.avgKmpl(segs.slice(-5));
    const t = RK.today(), month = RK.totalsFor(D, v.id, RK.monthStart(t), t).expense, cpk = RK.costPerKm(v, D, t), rems = remList(S, v), alert = rems.some((x) => x.st.status !== 'aman'), odo = RK.currentOdometer(v, D);
    return `<header class="hero"><div class="hero-row"><button class="pill" data-act="veh-switch" aria-haspopup="dialog">${ic(vIcon(v), 20)}<span class="vname" style="max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(v.name)}</span>${ic('chev', 16)}</button>
      <a class="bellbtn" href="#/pengingat" aria-label="Pengingat${alert ? ', ada yang perlu perhatian' : ''}">${ic('bell', 22)}${alert ? '<span class="dot"></span>' : ''}</a></div>
      <div class="gaugewrap"><div class="gcol">${gauge(avg)}<span class="lime">${esc(monthDelta(segs))}</span></div><div class="side">
        <div class="mini">${ic('gauge', 20)}<div><small>Odometer</small><b class="tnum">${fmtInt(odo)} km</b></div></div>
        <div class="mini">${ic('coin', 20)}<div><small>Biaya per km</small><b class="tnum">${cpk ? 'Rp ' + fmtInt(cpk) : '–'}</b></div></div>
        <div class="mini">${ic('chart', 20)}<div><small>Bulan ini</small><b class="tnum">${fmtRpShort(month)}</b></div></div></div></div>
      </header>
      <main class="body"><h1 class="sr" id="pagetitle" tabindex="-1">Beranda RodaKu</h1>${S.showInstall ? installBanner() : ''}
      <section class="card" aria-label="Efisiensi konsumsi BBM"><div class="hero-row" style="gap:8px;margin-bottom:2px"><span style="color:var(--accent-fg)">${ic('gauge', 20)}</span><b style="font-size:15px;flex:1">Efisiensi konsumsi BBM</b><span class="small muted">km/L per isian</span></div>${bars(segs)}</section>
      <section aria-label="Pengingat servis"><div class="sec"><h2>Pengingat servis berikutnya</h2><a href="#/pengingat">Lihat semua</a></div>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:-6px">${rems.length ? rems.slice(0, 3).map((x) => remCard(x)).join('') : `<div class="card empty" style="padding:16px">Belum ada pengingat.<button class="addbtn" data-act="go" data-to="#/tambah/pengingat" style="max-width:260px">${ic('plus', 20, 2.6)}Tambah pengingat</button></div>`}</div></section></main>${fab()}${tabs('beranda')}`;
  }

  // ---------- Pengingat ----------
  function pengingat(S) {
    const v = vehicle(S); if (!v) return onboarding(S);
    const rems = remList(S, v), c = (s) => rems.filter((x) => x.st.status === s).length;
    return `<header class="hero">${heroTitle('bell', 'Pengingat · ' + v.name)}<div class="sub">${rems.length ? c('terlambat') + ' terlambat, ' + c('segera') + ' segera, ' + c('aman') + ' aman' : 'Belum ada pengingat aktif'}</div><div class="big">${rems.length} aktif</div></header>
      <main class="body">${rems.map((x) => remCard(x, true)).join('')}<button class="addbtn" data-act="go" data-to="#/tambah/pengingat">${ic('plus', 20, 2.6)}Tambah pengingat</button></main>${fab()}${tabs('pengingat')}`;
  }

  // ---------- Laporan ----------
  const PERIODS = [['bulan', 'Bulan'], ['enam', '6 bulan'], ['tahun', 'Tahun'], ['kustom', 'Kustom']];
  const PLABEL = { bulan: 'bulan ini', enam: '6 bulan', tahun: 'tahun ini', kustom: 'periode ini' }, PPREV = { bulan: 'bulan lalu', enam: '6 bulan lalu', tahun: 'tahun lalu', kustom: 'periode sebelumnya' };
  function laporanHero(S, v) {
    const r = RK.periodRange(S.period, RK.today(), S.custom), tot = RK.totalsFor(S.data, v.id, r.from, r.to), prev = RK.totalsFor(S.data, v.id, RK.previousRange(r).from, RK.previousRange(r).to).expense;
    const chip = prev > 0 ? (tot.expense >= prev ? '+' : '−') + Math.round(Math.abs(tot.expense - prev) / prev * 100) + '% vs ' + PPREV[S.period] : 'Belum ada pembanding';
    return { html: `<header class="hero">${heroTitle('chart', 'Laporan · ' + v.name, 'Total pengeluaran, ' + PLABEL[S.period])}<div class="big tnum">${fmtRpShort(tot.expense)}</div><div><span class="lime">${esc(chip)}</span></div></header>`, r, tot };
  }
  const subTabs = (S) => `<div class="seg" role="group" aria-label="Tampilan laporan"><button type="button" class="${S.laporanTab === 'ringkasan' ? 'on' : ''}" aria-pressed="${S.laporanTab === 'ringkasan'}" data-act="lap-tab" data-tab="ringkasan">Ringkasan</button><button type="button" class="${S.laporanTab === 'transaksi' ? 'on' : ''}" aria-pressed="${S.laporanTab === 'transaksi'}" data-act="lap-tab" data-tab="transaksi">Transaksi</button></div>`;
  function lineChart(segs) {
    if (segs.length < 2) return `<div class="empty" style="padding:18px">${segs.length ? 'Baru ada 1 data konsumsi di periode ini.' : 'Belum ada data konsumsi di periode ini.'}<br>Catat isian BBM dengan tangki penuh.</div>`;
    const W = 340, H = 130, pad = 14, vals = segs.map((s) => s.kmpl), lo = Math.min(...vals) - 0.5, hi = Math.max(...vals) + 0.5;
    const pts = segs.map((s, i) => [pad + (i * (W - 2 * pad)) / (segs.length - 1), 10 + (1 - (s.kmpl - lo) / (hi - lo)) * (H - 20)]);
    const line = pts.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ');
    return `<svg viewBox="0 0 ${W} ${H + 18}" width="100%" role="img" aria-label="Konsumsi per isian, dari ${RK.fmtFix(vals[0], 1)} ke ${RK.fmtFix(vals[vals.length - 1], 1)} km per liter"><defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--accent-fg)" stop-opacity=".35"/><stop offset="1" style="stop-color:var(--accent-fg)" stop-opacity="0"/></linearGradient></defs>
      <polygon points="${line} ${pts[pts.length - 1][0].toFixed(1)},${H} ${pad},${H}" fill="url(#lg)"/><polyline points="${line}" fill="none" style="stroke:var(--accent-fg)" stroke-width="3.5" stroke-linejoin="round"/>
      ${pts.map((p) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4.5" style="fill:var(--card);stroke:var(--accent-fg)" stroke-width="3"/>`).join('')}
      <text x="${pad}" y="${H + 14}" font-size="12" class="cm">${fmtDateShort(segs[0].date)}</text><text x="${W - pad}" y="${H + 14}" text-anchor="end" font-size="12" class="cm">${fmtDateShort(segs[segs.length - 1].date)}</text></svg>`;
  }
  function laporan(S) {
    const v = vehicle(S); if (!v) return onboarding(S);
    const { html, r, tot } = laporanHero(S, v), segs = RK.consumptionSegments(S.data.refuellings.filter((x) => x.vehicle_id === v.id)).filter((s) => s.date >= r.from && s.date <= r.to);
    const avg = RK.avgKmpl(segs), share = (n) => (tot.expense ? Math.round((n / tot.expense) * 100) : 0), leg = (c, i, l, n) => `<div class="legend"><i style="background:${c}">${ic(i, 14, 2.4)}</i><span style="flex:1">${l}</span><b class="tnum">${fmtRpShort(n)}</b></div>`;
    return `${html}<main class="body">${subTabs(S)}${periodControls(S)}
      <section class="card" aria-label="Konsumsi"><b style="font-size:15px">Konsumsi (km/L) ${avg ? `<span style="color:var(--accent-fg)">${RK.fmtFix(avg, 1)} rata-rata</span>` : ''}</b>${lineChart(segs)}</section>
      <section class="card" aria-label="Rincian pengeluaran"><b style="font-size:15px;display:block;margin-bottom:6px">Ke mana uangnya</b>
        ${tot.expense ? `<div class="stack" role="img" aria-label="BBM ${share(tot.fuel)} persen, servis ${share(tot.service)} persen, lainnya ${share(tot.other)} persen"><div style="width:${share(tot.fuel)}%;background:#0f766e"></div><div style="width:${share(tot.service)}%;background:#b97d00"></div><div style="flex:1;background:#4a5fd0"></div></div>` : '<div class="muted small" style="padding:6px 0">Belum ada pengeluaran di periode ini.</div>'}
        ${leg('#0f766e', 'fuel', 'BBM', tot.fuel)}${leg('#b97d00', 'wrench', 'Servis', tot.service)}${leg('#4a5fd0', 'receipt', 'Pajak, tol, lainnya', tot.other)}
        <div style="border-top:1px solid var(--border);margin-top:6px;padding-top:6px">${leg('#7c3aed', 'coin', 'Pemasukan', tot.income)}<div class="legend"><span style="width:22px"></span><span style="flex:1;font-weight:600">Selisih (pemasukan − biaya)</span><b class="tnum" style="color:${tot.income - tot.expense >= 0 ? 'var(--accent-ink)' : 'var(--red-ink)'}">${tot.income - tot.expense >= 0 ? '+' : '−'}${fmtRpShort(Math.abs(tot.income - tot.expense))}</b></div></div></section></main>${fab()}${tabs('laporan')}`;
  }
  function periodControls(S) {
    return `<div class="chips" role="group" aria-label="Periode">${PERIODS.map(([k, l]) => chipBtn(l, S.period === k, `data-act="period" data-p="${k}"`, true)).join('')}</div>
      ${S.period === 'kustom' ? `<div class="two"><label class="field">Dari<span class="box"><input type="date" data-f="cfrom" value="${S.custom.from}"></span></label><label class="field">Sampai<span class="box"><input type="date" data-f="cto" value="${S.custom.to}"></span></label></div>` : ''}`;
  }
  const FILTERS = [['semua', 'Semua'], ['bbm', 'BBM'], ['servis', 'Servis'], ['biaya', 'Biaya'], ['pemasukan', 'Pemasukan']];
  function transaksi(S) {
    const v = vehicle(S); if (!v) return onboarding(S);
    const { html, r } = laporanHero(S, v), q = S.tx.q.trim().toLowerCase();
    let L = RK.transactions(S.data, v.id).filter((x) => x.date >= r.from && x.date <= r.to && (S.tx.filter === 'semua' || x.type === S.tx.filter));
    if (q) L = L.filter((x) => (x.title + ' ' + x.sub).toLowerCase().includes(q));
    const shown = L.slice(0, S.tx.limit);
    return `${html}<main class="body">${subTabs(S)}${periodControls(S)}<label class="search" aria-label="Cari transaksi">${ic('search', 20)}<input id="txq" type="search" data-f="txq" placeholder="Cari transaksi" value="${esc(S.tx.q)}"></label>
      <div class="chips tight" role="group" aria-label="Filter jenis">${FILTERS.map(([k, l]) => chipBtn(l, S.tx.filter === k, `data-act="txfilter" data-k="${k}"`, true)).join('')}</div>
      ${shown.length ? `<div class="card flush" id="txlist">${shown.map((x) => `<button class="row" data-act="tx-open" data-t="${x.table}" data-id="${x.id}">${blob(x.type, TYPEICON[x.type])}<span class="grow"><span class="t" style="display:block">${esc(x.title)}</span><span class="s" style="display:block">${fmtDateShort(x.date)}${x.sub ? ' · ' + esc(x.sub) : ''}</span></span><span class="amt tnum" style="color:${x.amount > 0 ? 'var(--violet-ink)' : 'var(--text)'}">${RK.signedRp(x.amount)}</span></button>`).join('')}</div>${L.length > shown.length ? `<button class="addbtn" data-act="tx-more">Tampilkan lebih banyak (${L.length - shown.length})</button>` : ''}`
      : `<div class="card empty">${q || S.tx.filter !== 'semua' ? 'Tidak ada transaksi yang cocok.' : 'Belum ada transaksi di periode ini.'}</div>`}</main>${fab()}${tabs('laporan')}`;
  }

  // ---------- Pengaturan ----------
  function pengaturan(S) {
    const act = RK.activeVehicles(S.data.vehicles).length, full = act >= 5, cur = vehicle(S);
    return `<header class="hero">${heroTitle('sliders', 'Pengaturan', 'Kendaraan, harga BBM, dan akun')}</header><main class="body">
      <section class="card" aria-label="Kendaraan saya" style="padding-bottom:14px"><div class="sec"><h2>Kendaraan saya</h2><span class="small muted">${act} dari 5 aktif</span></div>
      <div>${S.data.vehicles.map((v) => `<button class="row" data-act="veh-open" data-id="${v.id}">${blob(v.kind === 'motor' ? 'servis' : 'biaya', vIcon(v))}<span class="grow"><span class="t" style="display:block">${esc(v.name)}${cur && v.id === cur.id ? ' <span class="badge b-aman" style="margin-left:4px">Aktif dipakai</span>' : ''}${v.archived ? ' <span class="badge" style="background:var(--track);color:var(--muted);margin-left:4px">Diarsipkan</span>' : ''}</span><span class="s" style="display:block">${v.kind === 'motor' ? 'Motor' : 'Mobil'}${v.plate ? ' · ' + esc(v.plate) : ''} · ${fmtInt(RK.currentOdometer(v, S.data))} km</span></span>${ic('chevr', 18)}</button>`).join('')}</div>
      <button class="addbtn" style="margin-top:8px" data-act="go" data-to="#/tambah/kendaraan"${full ? ' disabled aria-describedby="limitmsg"' : ''}>${ic('plus', 20, 2.6)}Tambah kendaraan</button>${full ? '<div id="limitmsg" class="small" style="color:var(--red-ink);font-weight:600;margin-top:6px">Batas 5 kendaraan aktif tercapai. Arsipkan satu kendaraan dulu.</div>' : ''}</section>
      <section class="card flush" aria-label="Preferensi">${[['go', '#/pengaturan/harga', 'fuel', 'Harga BBM', S.data.prices.length + ' jenis'], ['', '', 'gauge', 'Satuan jarak', 'km'], ...(S.notStandalone ? [['install', '', 'install', 'Pasang aplikasi', 'Layar utama']] : []), ['acct', '', 'user', 'Akun', S.user ? S.user.email : ''], ['about', '', 'info', 'Tentang RodaKu', 'v1.0']]
      .map(([a, to, i, l, val]) => { const inner = `<span style="color:var(--accent-fg)">${ic(i, 20)}</span><span class="grow t" style="font-size:14px">${l}</span><span class="small muted" style="max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(val)}</span>${a ? ic('chevr', 18) : ''}`;
        return a ? `<button class="row" style="min-height:52px" data-act="${a}"${to ? ` data-to="${to}"` : ''}>${inner}</button>` : `<div class="row" style="min-height:52px">${inner}</div>`; }).join('')}</section></main>${tabs('pengaturan')}`;
  }
  function harga(S) {
    const names = Object.keys(RK.DEFAULT_PRICES).concat(S.data.prices.map((p) => p.fuel_type).filter((n) => !(n in RK.DEFAULT_PRICES)));
    return `<header class="hero"><div class="topbar"><button class="linkbtn" data-act="up" data-to="#/pengaturan">${ic('back', 20)}Pengaturan</button><div class="t" style="margin-right:80px" id="pagetitle" tabindex="-1">Harga BBM</div></div><div class="sub center" style="text-align:center">Dipakai untuk menghitung liter otomatis</div></header>
      <main class="body"><section class="card" style="padding:14px"><div class="hero-row" style="gap:8px"><b style="font-size:16px;flex:1">Harga per liter</b><span style="color:var(--accent-fg)">${ic('fuel', 20)}</span></div><div class="small muted" style="margin:2px 0 4px">Sesuaikan dengan harga di SPBU saat berubah. Catatan lama tidak ikut berubah.</div>
      ${names.map((n) => { const p = S.data.prices.find((x) => x.fuel_type === n); const pid = 'pr-' + n.replace(/\W+/g, '-'); return `<div class="row" style="min-height:64px"><label class="grow" for="${pid}"><b style="font-size:15px">${esc(n)}</b><span class="small muted" style="display:block">${p ? 'Diperbarui ' + fmtDate(p.updated_at.slice(0, 10)) : 'Belum diatur'}</span></label><span class="box" style="display:flex;align-items:center;gap:6px;height:44px;padding:0 12px;border:1.5px solid var(--input);border-radius:12px;background:var(--card)">Rp<input id="${pid}" data-f="price" data-name="${esc(n)}" inputmode="numeric" value="${fmtInt(S.F.prices[n] != null ? S.F.prices[n] : p ? p.price : 0)}" style="width:72px;border:0;outline:0;font-weight:700;font-size:15px;text-align:right;background:transparent"><span class="small muted">/ L</span></span></div>`; }).join('')}</section></main>
      <div class="footer"><button class="btn" data-act="save-harga"${S.busy ? ' disabled' : ''}>Simpan harga</button></div>`;
  }

  // ---------- forms ----------
  const fuelLabel = (n) => (n === 'Pertamax Turbo' ? 'Turbo' : n);
  const fld = (o) => `<label class="field" for="${o.id}">${o.label}<span class="box${o.ro ? ' ro' : ''}${o.error ? ' err' : ''}">${o.icon && o.type !== 'date' ? `<span style="color:var(--muted)">${ic(o.icon, 20)}</span>` : ''}<input id="${o.id}" ${o.data ? `data-f="${o.data}"` : ''} type="${o.type || 'text'}" ${o.mode ? `inputmode="${o.mode}"` : ''} value="${esc(o.value)}"${o.ro ? ' readonly' : ''}${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.error ? ` aria-invalid="true" aria-describedby="${o.id}-e"` : ''}${o.max ? ` maxlength="${o.max}"` : ''}${o.ac ? ` autocomplete="${o.ac}"` : ''}></span>${o.error ? `<span class="error" id="${o.id}-e" role="alert">${esc(o.error)}</span>` : o.help ? `<span class="help" id="${o.id}-h">${o.help}</span>` : ''}</label>`;
  const sw = (id, label, on, data) => `<label class="switch"><span class="l">${label}</span><input type="checkbox" role="switch" id="${id}" data-f="${data}"${on ? ' checked' : ''}><span class="tr"></span></label>`;
  const group = (label, items, cls) => `<fieldset><legend class="glabel">${label}</legend><div class="chips ${cls || ''}">${items}</div></fieldset>`;
  const E = (F, k) => F.errors[k] || '';
  function formShell(S, title, amountLabel, body, hero) {
    const F = S.F, v = vehicle(S);
    return `<header class="hero"><div class="topbar"><button class="linkbtn" data-act="cancel">Batal</button><h1 class="t" id="pagetitle" tabindex="-1" style="margin:0">${esc(title)}</h1></div>
      ${hero || `<label class="sub center" for="f-amount" style="text-align:center">${amountLabel}</label><div class="amount tnum"><input id="f-amount" data-f="amount" inputmode="numeric" autocomplete="off" placeholder="Rp 0" value="${F.amount ? 'Rp ' + fmtInt(F.amount) : ''}" style="width:100%;border:0;outline:0;background:transparent;color:#fff;text-align:center;font:inherit;letter-spacing:inherit" ${F.errors.amount ? 'aria-invalid="true" aria-describedby="amount-e"' : ''}></div>${F.errors.amount ? `<div class="center error" id="amount-e" role="alert" style="text-align:center;color:#ffd6d1;font-weight:700;font-size:13px">${esc(F.errors.amount)}</div>` : ''}`}
      ${F.chip ? `<div class="center" style="text-align:center"><span class="lime" id="f-chip">${esc(F.chip)}</span></div>` : ''}</header>
      <main class="body" style="padding-bottom:8px">${body}</main><div class="footer"><button class="btn" data-act="save" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Menyimpan…' : F.submit}</button></div>`;
  }
  const dateOdo = (S, optional) => { const F = S.F, v = vehicle(S), b = v ? RK.odometerBounds(v, S.data, F.date) : { lo: 0 };
    return `<div class="two">${fld({ id: 'f-odo', data: 'odometer', label: 'Odometer (km)', icon: 'gauge', mode: 'numeric', value: F.odometer ? fmtInt(F.odometer) : '', error: E(F, 'odometer'), help: optional ? 'Opsional' : 'Lebih dari ' + fmtInt(b.lo) })}${fld({ id: 'f-date', data: 'date', label: F.dateLabel || 'Tanggal', icon: 'cal', type: 'date', value: F.date, error: E(F, 'date') })}</div>`; };

  function formBBM(S) {
    const F = S.F, names = S.data.prices.map((p) => p.fuel_type), price = F.price;
    const body = group('Jenis BBM', names.map((n) => chipBtn(fuelLabel(n), F.fuel === n, `data-act="pick" data-k="fuel" data-v="${esc(n)}"`)).join(''), '')
      + fld({ id: 'f-liters', label: 'Liter terisi (otomatis)', icon: 'fuel', value: F.liters ? fmtDec(F.liters, 2) : '', ro: true, ph: '—', help: price ? 'Total ÷ harga ' + esc(F.fuel) + ' di Pengaturan (Rp ' + fmtInt(price) + ' / L).' : 'Atur harga ' + esc(F.fuel) + ' di Pengaturan.' })
      + fld({ id: 'f-note', data: 'note', label: 'Catatan / lokasi pembelian', icon: 'pin', value: F.note, help: 'Opsional. Nama SPBU atau catatan singkat.', max: 200 }) + dateOdo(S)
      + `<div>${sw('f-full', 'Tangki diisi penuh', F.full, 'full')}${sw('f-missed', 'Ada isian sebelumnya tidak tercatat', F.missed, 'missed')}</div>`;
    return formShell(S, 'Catat isi BBM', 'Total pembelian (Rp)', body);
  }
  const KINDCHIPS = (list, F) => list.map(([k, l]) => chipBtn(l, F.kind === k, `data-act="pick" data-k="kind" data-v="${k}"`)).join('');
  function formBiaya(S) {
    const F = S.F, body = group('Jenis biaya', KINDCHIPS(Object.entries(RK.BIAYA), F), 'three') + dateOdo(S, true) + fld({ id: 'f-note', data: 'note', label: 'Catatan', icon: 'pen', value: F.note, help: 'Opsional', max: 200 });
    return formShell(S, 'Catat biaya', 'Jumlah biaya (Rp)', body);
  }
  const SERVICES = ['Ganti oli', 'Rem', 'Ban', 'Aki', 'Berkala', 'Lainnya'];
  function formServis(S) {
    const F = S.F, v = vehicle(S), odo = F.odometer || 0;
    const nxt = (F.repKm ? 'Berikutnya: ' + fmtInt(odo + F.repKm) + ' km' : '') + (F.repKm && F.repMonths ? ' atau ' : '') + (F.repMonths ? RK.fmtDate(RK.addMonths(F.date, F.repMonths)) : '');
    const body = group('Jenis servis', SERVICES.map((n) => chipBtn(n, F.kind === n, `data-act="pick" data-k="kind" data-v="${n}"`)).join(''), 'three') + dateOdo(S).replace('Lebih dari', 'Dipakai untuk pengingat. Min.')
      + fld({ id: 'f-note', data: 'note', label: 'Bengkel / catatan', icon: 'pen', value: F.note, help: 'Opsional', max: 200 })
      + `<div>${sw('f-rem', 'Buat pengingat servis berikutnya', F.remind, 'remind')}${F.remind ? `<div class="two">${fld({ id: 'f-repkm', data: 'repKm', label: 'Ulangi tiap (km)', mode: 'numeric', value: F.repKm ? fmtInt(F.repKm) : '', error: E(F, 'repKm') })}${fld({ id: 'f-repmo', data: 'repMonths', label: 'atau tiap (bulan)', mode: 'numeric', value: F.repMonths || '' })}</div><div class="small muted" style="margin-top:4px;min-height:16px" id="f-next">${nxt}</div>${E(F, 'remind') ? `<div class="error small" role="alert" style="color:var(--red-ink);font-weight:600">${esc(E(F, 'remind'))}</div>` : ''}` : ''}</div>`;
    return formShell(S, 'Catat servis', 'Total biaya servis (Rp)', body);
  }
  function formPemasukan(S) {
    const F = S.F, body = group('Jenis pemasukan', KINDCHIPS(Object.entries(RK.PEMASUKAN), F), '') + dateOdo(S, true) + fld({ id: 'f-note', data: 'note', label: 'Catatan', icon: 'pen', value: F.note, help: 'Opsional', max: 200 })
      + `<div class="small muted" style="display:flex;gap:8px;align-items:flex-start">${ic('info', 16)}<span>Pemasukan dipakai di Laporan untuk menghitung selisih pemasukan dan biaya kendaraan ini.</span></div>`;
    return formShell(S, 'Catat pemasukan', 'Jumlah pemasukan (Rp)', body);
  }
  const RKINDS = { 'Ganti oli': ['Ganti oli mesin', 'jarak', 5000, 6], 'Pajak': ['Pajak tahunan', 'tanggal', 0, 12], 'Servis': ['Servis berkala', 'jarak', 10000, 6], 'Ban': ['Rotasi / ganti ban', 'jarak', 10000, 0], 'Aki': ['Cek aki', 'tanggal', 0, 12], 'Lainnya': ['', 'jarak', 5000, 0] };
  function formPengingat(S) {
    const F = S.F, v = vehicle(S), cur = RK.currentOdometer(v, S.data), hasKm = F.trigger !== 'tanggal', hasDate = F.trigger !== 'jarak';
    const body = group('Jenis pengingat', Object.keys(RKINDS).map((n) => chipBtn(n, F.kind === n, `data-act="pick" data-k="kind" data-v="${n}"`)).join(''), 'three')
      + fld({ id: 'f-title', data: 'title', label: 'Nama pengingat', icon: 'bell', value: F.title, error: E(F, 'title'), max: 80 })
      + group('Diingatkan berdasarkan', [['jarak', 'Jarak'], ['tanggal', 'Tanggal'], ['keduanya', 'Keduanya']].map(([k, l]) => chipBtn(l, F.trigger === k, `data-act="pick" data-k="trigger" data-v="${k}"`)).join(''), 'three')
      + (hasKm ? fld({ id: 'f-due-odo', data: 'dueOdo', label: 'Target odometer (km)', icon: 'gauge', mode: 'numeric', value: F.dueOdo ? fmtInt(F.dueOdo) : '', error: E(F, 'dueOdo'), help: 'Sekarang ' + fmtInt(cur) + ' km' + (F.dueOdo ? ', sisa ' + fmtInt(Math.max(0, F.dueOdo - cur)) + ' km' : '') }) : '')
      + (hasDate ? fld({ id: 'f-due-on', data: 'dueOn', label: 'Tanggal jatuh tempo', icon: 'cal', type: 'date', value: F.dueOn, error: E(F, 'dueOn') }) : '')
      + `<div>${sw('f-rep', 'Ulangi otomatis', F.repeat, 'repeat')}<div class="two">${F.repeat && hasKm ? fld({ id: 'f-repkm', data: 'repKm', label: 'Ulangi tiap (km)', mode: 'numeric', value: F.repKm ? fmtInt(F.repKm) : '' }) : ''}${F.repeat && hasDate ? fld({ id: 'f-repmo', data: 'repMonths', label: 'Ulangi tiap (bulan)', mode: 'numeric', value: F.repMonths || '' }) : ''}</div></div>`
      + `<div class="two">${hasKm ? fld({ id: 'f-bkm', data: 'beforeKm', label: 'Ingatkan sebelum (km)', mode: 'numeric', value: fmtInt(F.beforeKm) }) : ''}${hasDate ? fld({ id: 'f-bday', data: 'beforeDays', label: 'Ingatkan sebelum (hari)', mode: 'numeric', value: F.beforeDays }) : ''}</div>`;
    return formShell(S, 'Tambah pengingat', '', body, `<div class="sub center" style="text-align:center">${esc(v.name)} · ${fmtInt(cur)} km</div>`);
  }
  function formKendaraan(S) {
    const F = S.F, act = RK.activeVehicles(S.data.vehicles).length;
    const opt = (k, l, i) => `<label class="opt${F.kind === k ? ' on' : ''}"><input type="radio" name="jenis" value="${k}" data-f="vkind"${F.kind === k ? ' checked' : ''}>${ic(i, 38)}<span>${l}</span>${F.kind === k ? `<span class="ck" style="color:#fff">${ic('check', 14, 3.2)}</span>` : ''}</label>`;
    const body = `<fieldset><legend class="glabel">Jenis kendaraan</legend><div class="optgrid">${opt('mobil', 'Mobil', 'car')}${opt('motor', 'Motor', 'bike')}</div></fieldset>`
      + fld({ id: 'f-name', data: 'name', label: 'Nama kendaraan', icon: F.kind === 'motor' ? 'bike' : 'car', value: F.name, error: E(F, 'name'), max: 80, ph: F.kind === 'motor' ? 'Contoh: Honda Vario 125' : 'Contoh: Avanza 2019' })
      + fld({ id: 'f-plate', data: 'plate', label: 'Plat nomor', icon: 'plate', value: F.plate, error: E(F, 'plate'), help: 'Contoh: B 1234 ABC', max: 20, ac: 'off' })
      + fld({ id: 'f-odo', data: 'odometer', label: 'Odometer saat ini (km)', icon: 'gauge', mode: 'numeric', value: F.odometer ? fmtInt(F.odometer) : (F.odometer === 0 ? '0' : ''), error: E(F, 'odometer'), help: 'Angka di spidometer sekarang' })
      + fld({ id: 'f-tax', data: 'tax', label: 'Jatuh tempo pajak (opsional)', icon: 'cal', type: 'date', value: F.tax, help: 'Jika diisi, pengingat pajak dibuat otomatis' });
    return `<header class="hero"><div class="topbar"><button class="linkbtn" data-act="cancel">Batal</button><h1 class="t" id="pagetitle" tabindex="-1" style="margin:0">Tambah kendaraan</h1></div><div class="sub center" style="text-align:center">Maksimal 5 kendaraan aktif · terpakai ${act}</div></header>
      <main class="body" style="padding-bottom:8px">${act >= 5 ? '<div class="card" role="alert" style="color:var(--red-ink);font-weight:600;font-size:14px">Batas 5 kendaraan aktif tercapai. Arsipkan satu kendaraan dulu di Pengaturan.</div>' : ''}${body}</main>
      <div class="footer"><button class="btn" data-act="save"${S.busy || act >= 5 ? ' disabled' : ''}>${S.busy ? 'Menyimpan…' : 'Simpan kendaraan'}</button></div>`;
  }
  const FORMS = { bbm: formBBM, biaya: formBiaya, servis: formServis, pemasukan: formPemasukan, pengingat: formPengingat, kendaraan: formKendaraan };

  // ---------- sheets / menu ----------
  const sheet = (title, body) => `<div class="scrim light" data-act="sheet-close" role="presentation"><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}" data-stop><div class="grab"></div><h3>${esc(title)}</h3>${body}</div></div>`;
  const optRow = (act, icon, label, attrs, danger) => `<button class="opt-row${danger ? ' danger' : ''}" data-act="${act}" ${attrs || ''}><span style="color:${danger ? 'var(--red-ink)' : 'var(--accent)'}">${ic(icon, 22)}</span>${label}</button>`;
  const menu = () => `<div class="scrim" data-act="menu-close" role="presentation"><div class="menu" role="menu" aria-label="Tambah catatan">${[['pemasukan', 'coin', 'Pemasukan', 'c-pemasukan'], ['biaya', 'receipt', 'Biaya (tol, parkir, pajak, dll)', 'c-biaya'], ['servis', 'wrench', 'Servis', 'c-servis'], ['bbm', 'fuel', 'Isi BBM', 'c-bbm']]
    .map(([k, i, l, c]) => `<button role="menuitem" data-act="go" data-to="#/tambah/${k}" aria-label="Tambah ${l}"><span class="lab">${l}</span><span class="ic ${c}">${ic(i, 26)}</span></button>`).join('')}</div><button class="fab close" data-act="menu-close" aria-label="Tutup menu tambah">${ic('x', 28, 2.6)}</button></div>`;
  const vehSwitch = (S) => { const a = RK.activeVehicles(S.data.vehicles), cur = vehicle(S);
    return sheet('Pilih kendaraan', a.map((v) => `<button class="opt-row" data-act="veh-pick" data-id="${v.id}"><span style="color:var(--accent-fg)">${ic(vIcon(v), 22)}</span><span style="flex:1">${esc(v.name)}<span class="small muted" style="display:block;font-weight:500">${v.plate ? esc(v.plate) + ' · ' : ''}${fmtInt(RK.currentOdometer(v, S.data))} km</span></span>${cur && cur.id === v.id ? `<span style="color:var(--accent-fg)">${ic('check', 20, 3)}</span>` : ''}</button>`).join('') + optRow('go', 'plus', 'Tambah kendaraan', 'data-to="#/tambah/kendaraan"')); };
  const toastEl = (S) => (S.toast ? `<div class="toast${S.toast.err ? ' err' : ''}" role="${S.toast.err ? 'alert' : 'status'}">${esc(S.toast.msg)}</div>` : '');

  RK.ui = { esc, ic, mark, vehicle, vIcon, remList, login, recovery, onboarding, beranda, pengingat, laporan, transaksi, pengaturan, harga, FORMS, RKINDS, SERVICES, sheet, optRow, menu, vehSwitch, toastEl, TYPEICON };
})(typeof window !== 'undefined' ? window : globalThis);
