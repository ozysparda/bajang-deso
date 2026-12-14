# 🌿 Bajang Deso — Website Turnamen MLBB

Website statis (HTML + CSS + JS, tanpa build step) untuk Bajang Deso:

- **`index.html`** — landing page organisasi: hero, kegiatan yang sedang berlangsung (Turnamen MLBB), tentang, kontak.
- **`daftar.html`** — halaman pendaftaran turnamen: SK, jadwal, dan formulir pendaftaran tim (data kapten, roster 5 player + cadangan dengan positioning, tanggal lahir, konfirmasi 16+ & follow Instagram).
- Submit formulir → ringkasan rapi otomatis disiapkan untuk dikirim ke WhatsApp panitia, dengan opsi salin / unduh `.txt`.

## Struktur

```
bajang-deso/
├── index.html
├── daftar.html
├── assets/
│   ├── style.css
│   ├── app.js          # logika form pendaftaran (hanya dipakai daftar.html)
│   └── logo.jpeg
└── README.md
```

## Coba di lokal

Buka `index.html` langsung di browser, atau jalankan server lokal:

```bash
python -m http.server 8080
# lalu buka http://localhost:8080
```

## Kustomisasi

| Yang diubah | Di mana |
|---|---|
| Nomor WhatsApp panitia, usia minimal | `CONFIG` di `assets/app.js` |
| Teks, jadwal, harga, link Instagram | `index.html` / `daftar.html` |
| Warna & tampilan | variabel `:root` di `assets/style.css` |

Catatan: formulir web ini tidak menyimpan file. Foto KTP/KK dikirim peserta lewat WhatsApp setelah submit, sesuai instruksi di halaman.

## Deploy ke GitHub + Vercel

### 1. GitHub

```bash
cd bajang-deso
git init -b main
git add .
git commit -m "Website Turnamen MLBB Bajang Deso"
```

Buat repo baru (misal `bajang-deso`) di https://github.com/new, lalu:

```bash
git remote add origin https://github.com/USERNAME/bajang-deso.git
git push -u origin main
```

### 2. Vercel

- Buka https://vercel.com/new → **Import Git Repository** → pilih repo `bajang-deso`.
- Framework preset: **Other**, build command & output kosongkan (situs statis).
- Klik **Deploy**. Hasilnya: `https://bajang-deso.vercel.app` (bisa ganti nama di Project Settings → Domains).

Atau lewat CLI:

```bash
npm i -g vercel
vercel
vercel --prod
```

Setiap `git push` ke `main` akan otomatis deploy ulang di Vercel.
