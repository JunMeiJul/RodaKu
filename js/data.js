/* Data layer. Two adapters with the same interface: Supabase (real) and Demo (in-browser sample data). */
(function (root) {
  'use strict';
  const RK = (root.RK = root.RK || {});
  const L = RK;
  const TABLES = { vehicles: 'rk_vehicles', prices: 'rk_fuel_prices', refuellings: 'rk_refuellings', expenses: 'rk_expenses',
    services: 'rk_services', incomes: 'rk_incomes', reminders: 'rk_reminders' };
  const DEFAULT_PRICES = { 'Pertalite': 10000, 'Pertamax': 15000, 'Pertamax Turbo': 19500, 'Solar': 6800 };
  const uid = () => (root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : 'id-' + Math.random().toString(16).slice(2) + Date.now());

  function friendly(e) {
    const m = String((e && e.message) || e || 'Terjadi kesalahan.');
    if (/Invalid login credentials/i.test(m)) return 'Email atau kata sandi salah.';
    if (/Email not confirmed/i.test(m)) return 'Email belum dikonfirmasi. Cek kotak masuk email kamu.';
    if (/already registered/i.test(m)) return 'Email ini sudah terdaftar. Coba masuk.';
    if (/Password should be at least/i.test(m)) return 'Kata sandi minimal 6 karakter.';
    if (/rate limit/i.test(m)) return 'Terlalu sering mencoba. Tunggu sebentar lalu ulangi.';
    if (e && (e.code === '23505' || /duplicate key|unique/i.test(m))) return 'Plat nomor ini sudah dipakai kendaraan lain.';
    if (/Batas 5 kendaraan/.test(m)) return 'Batas 5 kendaraan aktif tercapai. Arsipkan satu kendaraan dulu.';
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Tidak bisa terhubung ke server. Periksa koneksi internet.';
    return m;
  }
  const fail = (e) => { const err = new Error(friendly(e)); err.original = e; throw err; };

  // ---------------- Supabase ----------------
  function supabaseAdapter(cfg) {
    if (!root.supabase || !root.supabase.createClient) throw new Error('Library Supabase tidak termuat.');
    const sb = root.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
    let user = null;
    // Always resolve the id from the live session (never rely on a cached value).
    async function userId() {
      if (user && user.id) return user.id;
      const { data } = await sb.auth.getSession(); user = data.session ? data.session.user : null;
      if (!user) throw new Error('Sesi berakhir. Silakan masuk lagi.');
      return user.id;
    }
    return {
      mode: 'supabase',
      async session() {
        const { data } = await sb.auth.getSession();
        user = data.session ? data.session.user : null;
        return user ? { id: user.id, email: user.email } : null;
      },
      async signIn(email, password) {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) fail(error);
        user = data.user;
      },
      async signUp(email, password) {
        const { data, error } = await sb.auth.signUp({ email, password });
        if (error) fail(error);
        user = data.session ? data.user : null;
        return { needsConfirm: !data.session };
      },
      async signOut() { await sb.auth.signOut(); user = null; },
      // Auth events (PASSWORD_RECOVERY, SIGNED_OUT, ...). Returns an unsubscribe function.
      onAuth(cb) { const { data } = sb.auth.onAuthStateChange((event, session) => cb(event, session)); return () => data.subscription.unsubscribe(); },
      async resetPassword(email) {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: root.location.origin + root.location.pathname });
        if (error) fail(error);
      },
      async updatePassword(password) { const { error } = await sb.auth.updateUser({ password }); if (error) fail(error); },
      // Live sync: the server pushes every INSERT/UPDATE/DELETE on our tables (Row Level Security still applies).
      subscribe(handler, onStatus) {
        let ch = sb.channel('rk-live-' + Math.random().toString(36).slice(2));
        for (const [key, table] of Object.entries(TABLES)) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table }, (p) => handler({ key, type: p.eventType, row: p.new, old: p.old }));
        ch.subscribe((status) => { if (onStatus) onStatus(status); });
        return () => { sb.removeChannel(ch); };
      },
      async loadAll() {
        const out = {};
        await Promise.all(Object.entries(TABLES).map(async ([k, t]) => {
          let rows = [], from = 0;
          const orderBy = k === 'prices' ? 'fuel_type' : 'created_at'; // rk_fuel_prices has no created_at column
          for (;;) { // page through (server returns at most 1000 rows per request)
            const { data, error } = await sb.from(t).select('*').order(orderBy, { ascending: true }).range(from, from + 999);
            if (error) fail(error);
            rows = rows.concat(data); if (data.length < 1000) break; from += 1000;
          }
          out[k] = rows;
        }));
        if (!out.prices.length) { await this.seedPrices(); const { data, error } = await sb.from(TABLES.prices).select('*'); if (error) fail(error); out.prices = data || []; }
        return out;
      },
      async seedPrices() {
        const id = await userId();
        const rows = Object.entries(DEFAULT_PRICES).map(([fuel_type, price]) => ({ user_id: id, fuel_type, price }));
        const { error } = await sb.from(TABLES.prices).upsert(rows, { onConflict: 'user_id,fuel_type', ignoreDuplicates: true });
        if (error) fail(error);
      },
      async insert(k, row) { const { data, error } = await sb.from(TABLES[k]).insert(row).select().single(); if (error) fail(error); return data; },
      async update(k, id, patch) { const { data, error } = await sb.from(TABLES[k]).update(patch).eq('id', id).select().single(); if (error) fail(error); return data; },
      async remove(k, id) { const { error } = await sb.from(TABLES[k]).delete().eq('id', id); if (error) fail(error); },
      async setPrice(fuel_type, price) {
        const id = await userId();
        const { data, error } = await sb.from(TABLES.prices).upsert({ user_id: id, fuel_type, price, updated_at: new Date().toISOString() }, { onConflict: 'user_id,fuel_type' }).select().single();
        if (error) fail(error); return data;
      }
    };
  }

  // ---------------- Demo (sample data in this browser) ----------------
  function demoSeed() {
    const T = L.today(), day = (n) => L.toISO(new Date(L.parseISO(T).getTime() + n * 864e5));
    const mk = (extra) => ({ id: uid(), user_id: 'demo', created_at: new Date().toISOString(), ...extra });
    const av = mk({ kind: 'mobil', name: 'Avanza 2019', plate: 'B 1234 ABC', odometer_start: 80000, tax_due_on: day(-3), archived: false });
    const vr = mk({ kind: 'motor', name: 'Honda Vario 125', plate: 'B 3456 XYZ', odometer_start: 18250, tax_due_on: null, archived: false });
    const br = mk({ kind: 'mobil', name: 'Brio', plate: 'B 7788 QRS', odometer_start: 41900, tax_due_on: null, archived: false });
    // Seven full-tank fills, 12 days apart; the last one is 5 days ago and ends at 84.210 km.
    const Ls = [30.5, 31.2, 32.0, 29.8, 31.0, 28.9, 32.4], Ks = [11.0, 11.2, 11.6, 10.9, 11.5, 11.8, 12.0];
    const kms = Ls.map((l, i) => Math.round(l * Ks[i]));
    let odo = 84210 - kms.reduce((a, b) => a + b, 0); const fills = [];
    fills.push(mk({ vehicle_id: av.id, occurred_on: day(-5 - 12 * Ls.length), odometer: odo, fuel_type: 'Pertamax', liters: 30, price_per_liter: 15000, total: 450000, full_tank: true, missed_previous: false, note: null }));
    Ls.forEach((l, i) => { odo += kms[i]; fills.push(mk({ vehicle_id: av.id, occurred_on: day(-5 - 12 * (Ls.length - 1 - i)), odometer: odo, fuel_type: 'Pertamax', liters: l, price_per_liter: 15000, total: Math.round(l * 15000), full_tank: true, missed_previous: false, note: i === Ls.length - 1 ? 'SPBU Pertamina Margonda' : null })); });
    const services = [mk({ vehicle_id: av.id, occurred_on: day(-100), kind: 'Ganti oli', cost: 480000, odometer: 80010, note: 'Bengkel Auto Jaya' }),
      mk({ vehicle_id: av.id, occurred_on: day(-16), kind: 'Rem', cost: 650000, odometer: 83500, note: 'Kampas depan' })];
    const expenses = [mk({ vehicle_id: av.id, occurred_on: day(-7), kind: 'tol', amount: 24000, odometer: 83842, note: 'Jagorawi' }),
      mk({ vehicle_id: av.id, occurred_on: day(-25), kind: 'parkir', amount: 15000, odometer: null, note: 'Mal' }),
      mk({ vehicle_id: av.id, occurred_on: day(-32), kind: 'pajak', amount: 1100000, odometer: null, note: 'Pajak tahunan' })];
    const incomes = [mk({ vehicle_id: av.id, occurred_on: day(-5), kind: 'ongkos', amount: 350000, odometer: null, note: 'Antar penumpang' })];
    const rem = (e) => mk({ done_at: null, due_odometer: null, due_on: null, repeat_km: null, repeat_months: null, remind_before_km: 500, remind_before_days: 14, kind: 'lainnya', ...e });
    const reminders = [
      rem({ vehicle_id: av.id, title: 'Pajak tahunan', kind: 'Pajak', trigger: 'tanggal', due_on: day(-3), repeat_months: 12 }),
      rem({ vehicle_id: av.id, title: 'Ganti oli mesin', kind: 'Ganti oli', trigger: 'jarak', due_odometer: 84660, repeat_km: 5000 }),
      rem({ vehicle_id: av.id, title: 'Rotasi ban', kind: 'Ban', trigger: 'keduanya', due_odometer: 90000, due_on: day(205), repeat_km: 10000 })];
    const prices = Object.entries(DEFAULT_PRICES).map(([fuel_type, price]) => ({ user_id: 'demo', fuel_type, price, updated_at: new Date().toISOString() }));
    return { vehicles: [av, vr, br], prices, refuellings: fills, expenses, services, incomes, reminders };
  }

  function demoAdapter() {
    const KEY = 'rk_demo_v1';
    let db = null;
    const save = () => { try { root.localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* storage may be unavailable */ } };
    const load = () => { try { const s = root.localStorage.getItem(KEY); if (s) return JSON.parse(s); } catch (e) { /* ignore */ } return null; };
    db = load() || demoSeed(); save();
    const err = (m) => { throw new Error(m); };
    return {
      mode: 'demo',
      async session() { return { id: 'demo', email: 'demo@rodaku.app' }; },
      async signIn() {}, async signUp() { return { needsConfirm: false }; },
      async signOut() { db = demoSeed(); save(); },
      onAuth() { return () => {}; },
      async resetPassword() {}, async updatePassword() {},
      // Demo "live sync": another tab of this browser changed the sample data.
      subscribe(handler, onStatus) {
        const on = (e) => { if (e.key !== KEY) return; const fresh = load(); if (fresh) { db = fresh; handler({ type: 'reload' }); } };
        root.addEventListener('storage', on); if (onStatus) onStatus('SUBSCRIBED');
        return () => root.removeEventListener('storage', on);
      },
      async loadAll() { return JSON.parse(JSON.stringify(db)); },
      async insert(k, row) {
        const r = { id: uid(), user_id: 'demo', created_at: new Date().toISOString(), ...row };
        if (k === 'vehicles') {
          if (!r.archived && db.vehicles.filter((v) => !v.archived).length >= 5) err('Batas 5 kendaraan aktif tercapai. Arsipkan satu kendaraan dulu.');
          if (r.plate && db.vehicles.some((v) => v.plate && v.plate.trim().toUpperCase() === r.plate.trim().toUpperCase())) err('Plat nomor ini sudah dipakai kendaraan lain.');
        } else if (k !== 'prices' && !db.vehicles.some((v) => v.id === r.vehicle_id)) err('Kendaraan tidak ditemukan.');
        db[k].push(r); save(); return JSON.parse(JSON.stringify(r));
      },
      async update(k, id, patch) {
        const r = db[k].find((x) => x.id === id); if (!r) err('Data tidak ditemukan.');
        if (k === 'vehicles' && patch.archived === false && r.archived && db.vehicles.filter((v) => !v.archived).length >= 5) err('Batas 5 kendaraan aktif tercapai. Arsipkan satu kendaraan dulu.');
        Object.assign(r, patch); save(); return JSON.parse(JSON.stringify(r));
      },
      async remove(k, id) {
        db[k] = db[k].filter((x) => x.id !== id);
        if (k === 'vehicles') for (const t of ['refuellings', 'expenses', 'services', 'incomes', 'reminders']) db[t] = db[t].filter((x) => x.vehicle_id !== id);
        save();
      },
      async setPrice(fuel_type, price) {
        let r = db.prices.find((p) => p.fuel_type === fuel_type);
        if (r) { r.price = price; r.updated_at = new Date().toISOString(); } else { r = { user_id: 'demo', fuel_type, price, updated_at: new Date().toISOString() }; db.prices.push(r); }
        save(); return r;
      }
    };
  }

  RK.DEFAULT_PRICES = DEFAULT_PRICES;
  RK.friendlyError = friendly;
  RK.makeData = (cfg) => (cfg.mode === 'demo' ? demoAdapter() : supabaseAdapter(cfg));
  RK.demoSeed = demoSeed;
  if (typeof module !== 'undefined' && module.exports) module.exports = RK;
})(typeof window !== 'undefined' ? window : globalThis);
