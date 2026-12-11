# RodaKu

Aplikasi web (PWA) untuk mencatat **isi BBM, biaya, servis, dan pemasukan** kendaraan, memantau **efisiensi konsumsi (km/L)**, dan mendapat **pengingat servis**. Dibuat untuk dipakai di HP (iPhone dan Android), dipasang ke layar utama seperti aplikasi biasa.

- Satu akun bisa punya sampai **5 kendaraan aktif** (mobil atau motor).
- Liter BBM terisi **otomatis**: kamu cukup mengisi total rupiah; harga per liter diatur di Pengaturan.
- Data tersimpan di **Supabase** (login email dan kata sandi, termasuk lupa kata sandi). Setiap pengguna hanya bisa melihat datanya sendiri.
- **Sinkron langsung:** catatan yang ditambah, diubah, atau dihapus di satu HP muncul di HP lain yang sedang membuka aplikasi tanpa perlu memuat ulang (Supabase Realtime). Saat aplikasi kembali dibuka dari latar belakang, datanya dimuat ulang otomatis.
- Tanpa langkah build: HTML + CSS + JavaScript biasa, siap di-host di **GitHub Pages**.

## Pasang di GitHub Pages

1. Buat repositori GitHub, lalu unggah **seluruh isi folder ini** (termasuk `.nojekyll`).
2. Di repositori: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, pilih branch `main` dan folder `/ (root)`, lalu Save.
3. Tunggu satu sampai dua menit. Alamatnya: `https://<username>.github.io/<nama-repo>/`.
4. Di Supabase: **Authentication → URL Configuration**, isi **Site URL** dengan alamat di atas (supaya link konfirmasi email membuka aplikasi yang benar).
5. **Lupa kata sandi:** di Supabase **Authentication → URL Configuration → Redirect URLs**, tambahkan alamat GitHub Pages yang sama. Tautan reset di email akan membuka layar "Buat kata sandi baru" di aplikasi.
6. Untuk pemakaian pribadi yang paling mudah: **Authentication → Providers → Email → matikan "Confirm email"**. Setelah itu daftar dan masuk langsung tanpa menunggu email. (Biarkan menyala kalau kamu ingin konfirmasi email.)

`js/config.js` sudah berisi alamat project dan *publishable key* project Supabase `rodaku`. Key ini memang dirancang publik; datamu aman karena dilindungi aturan akses per pengguna di database. **Jangan pernah** menaruh *secret / service_role key* di repositori.

## Pasang di layar utama HP

Aplikasi menampilkan banner **Pasang RodaKu di layar utama** di Beranda (bisa ditutup) dan baris **Pasang aplikasi** di Pengaturan. Di Android (Chrome) tombolnya langsung membuka dialog pasang; di iPhone dan browser lain tombolnya menampilkan langkah-langkahnya. Banner hilang sendiri kalau aplikasi sudah terpasang. Cara manual:

- **iPhone (Safari):** buka alamatnya → tombol Bagikan → **Tambah ke Layar Utama**.
- **Android (Chrome):** buka alamatnya → menu ⋮ → **Instal aplikasi** (atau Tambahkan ke layar utama).

## Mencoba tanpa server (mode demo)

Ubah `mode` di `js/config.js` jadi `'demo'`, atau buka `dist/rodaku-demo.html` (satu file, berisi data contoh yang tersimpan hanya di browser). `python3 tools/build-demo.py` membuat ulang file itu.

## Struktur

```
index.html            halaman tunggal (hash routing: #/beranda, #/laporan, ...)
css/app.css           gaya (token warna, mode terang dan gelap)
js/config.js          alamat Supabase dan mode (supabase | demo)
js/lib.js             logika inti: konsumsi BBM, pengingat, total laporan, format angka (murni, diuji)
js/data.js            lapisan data: adapter Supabase dan adapter demo (antarmuka sama)
js/ui.js              tampilan (fungsi yang mengembalikan HTML)
js/app.js             state, navigasi, event, penyimpanan
vendor/supabase.js    supabase-js 2.55.0 (disalin ke repo, tanpa CDN)
sw.js, manifest.webmanifest, icons/   PWA
supabase/schema.sql   skema database (sudah terpasang di project rodaku)
tests/                tes otomatis
```

## Database

Tabel (semua berawalan `rk_`, uang dalam rupiah utuh): `rk_vehicles`, `rk_fuel_prices`, `rk_refuellings`, `rk_expenses`, `rk_services`, `rk_incomes`, `rk_reminders`.

- **Keamanan:** Row Level Security di semua tabel; hanya pemilik (`user_id = auth.uid()`) yang bisa membaca atau mengubah. Kunci asing gabungan `(vehicle_id, user_id)` mencegah catatan menempel ke kendaraan milik orang lain. Pengguna tanpa login (`anon`) tidak punya akses.
- **Batas 5 kendaraan aktif** dijaga oleh trigger database (bukan hanya tampilan). Plat nomor unik per akun (tidak peduli huruf besar/kecil).
- **Harga BBM** disalin ke tiap catatan saat disimpan (`price_per_liter`), jadi mengubah harga di Pengaturan tidak mengubah catatan lama.
- Project Supabase ini juga berisi tabel lain dari rancangan lama (`vehicles`, `fuel_transactions`, dan seterusnya, **tanpa** login dan terbuka untuk publik). RodaKu tidak memakai dan tidak mengubahnya. Sebaiknya kamu periksa dan hapus atau kunci tabel itu kalau tidak terpakai.

## Cara hitung konsumsi

Konsumsi dihitung **antara dua isian tangki penuh**: jarak ÷ total liter dari isian setelah isian penuh pertama sampai isian penuh berikutnya (isian sebagian ikut dijumlahkan). Kalau kamu menyalakan "Ada isian sebelumnya tidak tercatat", bagian itu dilewati supaya angkanya tidak salah.

## Tes

Fungsi login diuji dengan **klien Supabase asli melawan server Supabase tiruan** (`tests/auth-mock.py`), karena lingkungan pengembangan tidak bisa menjangkau supabase.co. Tes itu membuktikan alur aplikasi dan bentuk permintaannya; yang tidak terbukti oleh tes itu adalah pengaturan project Supabase-mu (misalnya apakah "Confirm email" menyala dan apakah email terkirim). Itu perlu dicoba sekali setelah upload.

```bash
node tests/lib.test.js                # logika inti dan data demo
node tests/supabase-adapter.test.js   # query ke Supabase (dengan klien tiruan)
python3 tools/build-demo.py && python3 tests/e2e.py && python3 tests/contrast.py   # perlu: pip install playwright; playwright install chromium
python3 tests/served.py               # situs asli lewat http: login, CSP, service worker, manifest
python3 tests/nav.py                  # tombol Kembali HP: pindah tab tidak menumpuk riwayat
python3 tests/auth-mock.py            # daftar, masuk, lupa kata sandi, sesi berakhir, sinkron langsung (server tiruan)
```

## Tombol Kembali

Pindah antar tab (Beranda, Pengingat, Laporan, Pengaturan) **mengganti** riwayat, tidak menumpuknya. Dari tab mana pun, Kembali menuju Beranda, dan Kembali sekali lagi keluar dari aplikasi. Form dan layar Harga BBM ditumpuk di atas halaman asalnya, lalu dilepas saat Simpan atau Batal.

## Batasan saat ini

- **Sinkron langsung** memakai tabel `rk_` yang sudah didaftarkan ke publikasi `supabase_realtime`. Kejadian hapus dari pengguna lain bisa sampai ke klien lain hanya berupa id acak (tanpa isi); aplikasi mengabaikannya.
- **Belum ada notifikasi push.** Pengingat tampil di dalam aplikasi (kartu di Beranda dan layar Pengingat, plus titik di ikon lonceng).
- **Perlu internet** untuk membuka data. Kerangka aplikasi di-cache supaya terbuka cepat, tetapi catatan belum bisa disimpan saat offline.
- Menekan Kembali saat panel (sheet) atau menu + terbuka belum menutup panelnya terlebih dulu; Kembali berlaku untuk halaman.
- Satuan jarak hanya km dan mata uang hanya rupiah.
- Catatan hanya bisa **dihapus**, belum bisa diedit (hapus lalu catat ulang).
- Ikon, logo, dan teks aplikasi ini orisinal; tidak memakai aset Drivvo.
