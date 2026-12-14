# 🌿 Bajang Deso — Website & Pendaftaran Turnamen MLBB

Website organisasi Bajang Deso + sistem pendaftaran Turnamen MLBB, lengkap dengan panel admin. Semuanya berjalan di **Vercel** (halaman statis + Vercel Functions) dengan penyimpanan lampiran di **Vercel Blob**.

- **`index.html`** — landing page organisasi: hero, kegiatan yang sedang berlangsung (Turnamen MLBB), tentang, kontak.
- **`daftar.html`** — halaman pendaftaran: SK & peraturan, jadwal (timeline menandai tanggal hari ini), formulir pendaftaran tim.
- **`admin.html`** — panel panitia rahasia (`/admin`, wajib password): daftar pendaftar, roster & NIK, lampiran KK/KTP & bukti follow, export Excel per tim / semua tim, export PDF per tim.
- **`api/index.js`** — Vercel Function untuk semua endpoint `/api/*`.
- **`server/`** — Express app yang sama (dipakai function Vercel dan bisa dijalankan lokal), plus lapisan storage (Vercel Blob atau folder lokal).

## Fitur pendaftaran

- Data tim & kapten: nama tim, kapten, nama lengkap, alamat, no HP/WA, Instagram.
- Roster 5 player inti + 1 cadangan opsional: Nama/IGN, ID MLBB, tanggal lahir, **NIK**, dan **foto KK/KTP** (bisa beberapa file per player).
- **Bukti follow Instagram** (bisa beberapa screenshot) + konfirmasi 16+, SK, dan domisili.
- Validasi di browser dan di server; gambar dikompres otomatis sebelum diunggah.
- Data tersimpan di server (bukan WhatsApp) dan hanya bisa dilihat lewat panel admin.

## Struktur

```
bajang-deso/
├── index.html
├── daftar.html
├── admin.html            # panel panitia (route /admin)
├── assets/               # style.css, app.js, logo.jpeg
├── api/
│   └── index.js          # Vercel Function (semua /api/*)
├── server/
│   ├── app.js            # Express app + semua route
│   ├── storage.js        # Vercel Blob / penyimpanan lokal
│   ├── server.js         # entry untuk server lokal
│   ├── .env.example
│   └── data/             # (lokal) registrations + uploads
├── vercel.json
└── package.json
```

## Menjalankan di lokal

```bash
npm install
copy server\.env.example server\.env    # Windows (cp di macOS/Linux)
# edit server/.env -> isi ADMIN_PASSWORD
npm start
```

Buka:

- Website: http://localhost:3000
- Admin: http://localhost:3000/admin (masukkan `ADMIN_PASSWORD`)

Tanpa `BLOB_READ_WRITE_TOKEN` / `BLOB_STORE_ID`, data disimpan ke folder `server/data/`.

## Deploy ke Vercel

Proyek ini sudah terhubung ke Vercel. Setelah `git push`, jalankan:

```bash
vercel deploy --prod
```

Atau hubungkan repository di dashboard Vercel supaya setiap push otomatis deploy.

Yang dibutuhkan di project Vercel:

| Environment variable | Keterangan |
|---|---|
| `ADMIN_PASSWORD` | Password panel admin (wajib) |
| `BLOB_STORE_ID` | Terisi otomatis saat Blob store dihubungkan ke project |
| `ALLOWED_ORIGINS` | Opsional, jika frontend di domain lain |
| `MAX_FILE_MB` | Opsional, batas per file (default 5) |

Blob store: **Vercel → Storage → Blob** (sudah ada: `bajang-deso-uploads`, akses private).

## Catatan

- Batas body Vercel Functions 4,5 MB per request; karena itu gambar dikompres di browser dan total lampiran dibatasi 4 MB.
- Backup: data pendaftar tersimpan sebagai blob `registrations/<ID>.json` dan `uploads/<ID>/*`. Bisa diunduh lewat CLI `vercel blob` atau dashboard Vercel Storage.
- Halaman admin tidak diindeks mesin pencari dan semua file lampiran hanya bisa dibuka setelah login.

## GitHub

```bash
git init -b main
git add .
git commit -m "Website & pendaftaran Turnamen MLBB Bajang Deso"
git remote add origin https://github.com/USERNAME/bajang-deso.git
git push -u origin main
```
