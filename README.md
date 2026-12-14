# 🌿 Bajang Deso — Website & Server Turnamen MLBB

Website organisasi Bajang Deso + sistem pendaftaran Turnamen MLBB:

- **`index.html`** — landing page organisasi: hero, kegiatan yang sedang berlangsung (Turnamen MLBB), tentang, kontak.
- **`daftar.html`** — halaman pendaftaran: SK, jadwal (timeline dengan penanda tanggal hari ini), dan formulir pendaftaran tim.
- **`server/`** — server Node.js/Express untuk menerima pendaftaran, menyimpan lampiran, dan halaman admin rahasia.

## Fitur pendaftaran

- Data tim & kapten: nama tim, kapten, nama lengkap, alamat, no HP/WA, Instagram.
- Roster 5 player inti + 1 cadangan opsional: Nama/IGN, ID MLBB, tanggal lahir, **NIK**, dan **foto KK/KTP per player**.
- **Screenshot bukti follow Instagram** + konfirmasi 16+, SK, dan follow akun.
- Validasi di browser dan di server (NIK 16 digit, usia 16+, tipe & ukuran file, field wajib).
- Pendaftaran tersimpan di server (bukan WhatsApp).

## Halaman admin rahasia

- URL: `/admin` (dilindungi password `ADMIN_PASSWORD`).
- Melihat semua pendaftar, roster lengkap dengan NIK, dan membuka lampiran KK/KTP & bukti follow.
- **Export Excel** per tim atau semua tim (`.xlsx`).
- **Export PDF** per tim lewat tampilan cetak browser (Print → Save as PDF).

## Struktur

```
bajang-deso/
├── index.html
├── daftar.html
├── assets/
│   ├── style.css
│   ├── app.js
│   └── logo.jpeg
├── server/
│   ├── server.js
│   ├── admin.html
│   ├── package.json
│   ├── .env.example
│   └── data/            # dibuat otomatis: registrations/*.json + uploads/<id>/
└── README.md
```

## Menjalankan

```bash
cd server
npm install
copy .env.example .env    # Windows  (cp di macOS/Linux)
# edit .env -> isi ADMIN_PASSWORD
npm start
```

Lalu buka:

- Website: http://localhost:3000
- Admin: http://localhost:3000/admin (masukkan `ADMIN_PASSWORD`)

Butuh Node.js 20+.

## Kustomisasi

| Yang diubah | Di mana |
|---|---|
| Password admin, port, origin CORS | `server/.env` |
| Batas ukuran file (default 5 MB) | `MAX_FILE_MB` di `server/server.js` |
| URL server kalau frontend dihosting terpisah | `CONFIG.apiBase` di `assets/app.js` |
| Bulan/tahun turnamen untuk penanda timeline | `EVENT` di `assets/app.js` |
| Teks, jadwal, SK, aturan | `index.html` / `daftar.html` |
| Warna & tampilan | variabel `:root` di `assets/style.css` |

Jika frontend di Vercel dan server di host lain, isi `CONFIG.apiBase` dengan URL server (contoh `https://api.bajangdeso.id`) dan izinkan origin frontend di `ALLOWED_ORIGINS` pada `.env` server.

## Penyimpanan data

Semua pendaftaran tersimpan di `server/data/`:

- `registrations/<ID>.json` — data tiap tim
- `uploads/<ID>/` — file KK/KTP dan bukti follow

Folder ini di-ignore git. **Backup** folder `server/data/` secara berkala (mis. sebelum turnamen dimulai).

## Deploy

Server ini butuh penyimpanan file permanen, jadi tidak bisa jalan di Vercel statis.

- Pastikan hosting Node.js dengan disk persisten (VPS, Render, Railway, Fly.io, dsb.), lalu jalankan `npm start` di folder `server/`.
- Vercel tetap bisa dipakai untuk halaman statis (`index.html`, `daftar.html`, `assets/`) selama `CONFIG.apiBase` diarahkan ke server.
- Atau jalankan server di laptop panitia saat turnamen berlangsung.

## GitHub

```bash
git init -b main
git add .
git commit -m "Website & server Turnamen MLBB Bajang Deso"
git remote add origin https://github.com/USERNAME/bajang-deso.git
git push -u origin main
```
