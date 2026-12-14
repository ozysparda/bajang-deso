/**
 * Entry server lokal / VPS (bukan Vercel).
 * Jalankan dari root proyek: npm start
 */
import app, { PORT } from './app.js';

if (!process.env.ADMIN_PASSWORD) {
  console.warn('\n[PERINGATAN] ADMIN_PASSWORD belum diset - halaman admin tidak bisa login.');
  console.warn('Isi server/.env (contoh di server/.env.example) atau jalankan: ADMIN_PASSWORD=rahasia npm start\n');
}

app.listen(PORT, () => {
  console.log(`\nBajang Deso server jalan di http://localhost:${PORT}`);
  console.log(`Admin: http://localhost:${PORT}/admin\n`);
});
