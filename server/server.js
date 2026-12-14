/**
 * ============================================================
 *  Server Turnamen MLBB Bajang Deso
 * ============================================================
 *  - Menerima pendaftaran tim + lampiran (KK/KTP per player, bukti follow IG)
 *  - Menyimpan data di data/registrations/*.json dan file di data/uploads/<id>/
 *  - Halaman admin rahasia di /admin (login dengan ADMIN_PASSWORD)
 *  - Export Excel (.xlsx) dari halaman admin, plus tampilan cetak/PDF
 *
 *  Menjalankan:
 *    npm install
 *    ADMIN_PASSWORD=rahasia npm start
 *  Lalu buka http://localhost:3000
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import ExcelJS from 'exceljs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const REG_DIR = path.join(DATA_DIR, 'registrations');
const TMP_DIR = path.join(DATA_DIR, 'tmp');

const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const MAX_FILE_MB = 5;
const SESSION_HOURS = 12;

const ROLES = [
  { key: 'jungler', label: 'Jungler', optional: false },
  { key: 'roamer', label: 'Roamer', optional: false },
  { key: 'mid', label: 'Mid Lane', optional: false },
  { key: 'exp', label: 'EXP Lane', optional: false },
  { key: 'gold', label: 'Gold Lane', optional: false },
  { key: 'cadangan', label: 'Cadangan', optional: true }
];

const PHONE_RE = /^(\+62|62|0)8\d{8,12}$/;
const NIK_RE = /^\d{16}$/;

if (!ADMIN_PASSWORD) {
  console.error('\n[ERROR] ADMIN_PASSWORD belum diset.');
  console.error('Contoh: ADMIN_PASSWORD=rahasia123 npm start  (atau isi file server/.env)\n');
  process.exit(1);
}

for (const dir of [UPLOAD_DIR, REG_DIR, TMP_DIR]) fs.mkdirSync(dir, { recursive: true });

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

/* ------------------------------------------------------------
 * Helper umum
 * ---------------------------------------------------------- */

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest();

function safeEqual(a, b) {
  return crypto.timingSafeEqual(sha256(a), sha256(b));
}

function ageFrom(iso) {
  if (!iso) return null;
  const birth = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age -= 1;
  return age;
}

function isChecked(value) {
  return ['1', 'true', 'on', 'yes'].includes(String(value || '').toLowerCase());
}

function newRegistrationId() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `BD-${ymd}-${rand}`;
}

class ValidationError extends Error {}

/* ------------------------------------------------------------
 * Admin session (cookie bertanda tangan HMAC)
 * ---------------------------------------------------------- */

function adminToken(expires) {
  const sig = crypto
    .createHmac('sha256', sha256(ADMIN_PASSWORD))
    .update(`bd-admin:${expires}`)
    .digest('hex');
  return `${expires}.${sig}`;
}

function isValidAdminToken(token) {
  if (!token) return false;
  const [expiresRaw, sig] = String(token).split('.');
  const expires = Number(expiresRaw);
  if (!expires || !sig || Date.now() > expires) return false;
  const expected = adminToken(expires).split('.')[1];
  return safeEqual(sig, expected);
}

function getCookie(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return '';
}

function requireAdmin(req, res, next) {
  if (isValidAdminToken(getCookie(req, 'bd_admin'))) return next();
  res.status(401).json({ error: 'Belum login sebagai admin.' });
}

/* ------------------------------------------------------------
 * Upload pendaftaran
 * ---------------------------------------------------------- */

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, TMP_DIR),
  filename: (req, file, cb) =>
    cb(null, `${Date.now()}-${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`)
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: 8, fields: 30 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      return cb(new Error('Tipe file harus JPG, PNG, WEBP, atau PDF.'));
    }
    cb(null, true);
  }
});

const uploadFields = upload.fields([
  { name: 'igProof', maxCount: 1 },
  ...ROLES.map((role) => ({ name: `kk_${role.key}`, maxCount: 1 }))
]);

function cleanupTempFiles(req) {
  const files = req.files ? Object.values(req.files).flat() : [];
  for (const file of files) {
    try {
      if (fs.existsSync(file.path)) fs.rmSync(file.path, { force: true });
    } catch {
      /* abaikan */
    }
  }
}

function saveRegistration(req) {
  const body = req.body || {};
  const files = req.files || {};
  const errors = [];

  const namaTim = String(body.namaTim || '').trim();
  if (namaTim.length < 3 || namaTim.length > 40) errors.push('Nama tim harus 3-40 karakter.');

  const namaKapten = String(body.namaKapten || '').trim();
  if (namaKapten.length < 2 || namaKapten.length > 60) errors.push('Nama kapten wajib diisi.');

  const namaLengkap = String(body.namaLengkap || '').trim();
  if (namaLengkap.length < 3 || namaLengkap.length > 80) errors.push('Nama lengkap kapten wajib diisi.');

  const alamat = String(body.alamat || '').trim();
  if (alamat.length < 5 || alamat.length > 200) errors.push('Alamat wajib diisi (5-200 karakter).');

  const hp = String(body.hpKapten || '').replace(/[\s-]/g, '');
  if (!PHONE_RE.test(hp)) errors.push('Nomor HP kapten tidak valid (contoh: 082235337915).');

  const igRaw = String(body.igKapten || '').trim().replace(/^@+/, '');
  if (igRaw && !/^[A-Za-z0-9._]{1,30}$/.test(igRaw)) errors.push('Username Instagram kapten tidak valid.');

  let playersInput = [];
  try {
    playersInput = JSON.parse(String(body.players || '[]'));
  } catch {
    errors.push('Data roster tidak valid.');
  }
  if (!Array.isArray(playersInput)) {
    errors.push('Data roster tidak valid.');
    playersInput = [];
  }

  const igProof = (files.igProof || [])[0];
  if (!igProof) errors.push('Screenshot bukti follow Instagram wajib diunggah.');

  ROLES.forEach((role, index) => {
    const p = playersInput[index] || {};
    const nama = String(p.nama || '').trim();
    const mlid = String(p.mlid || '').trim();
    const nik = String(p.nik || '').trim();
    const lahir = String(p.lahir || '').trim();
    const kk = (files[`kk_${role.key}`] || [])[0];
    const used = Boolean(nama || mlid || nik || lahir || kk);

    if (role.optional && !used) return;

    const label = `Player ${index + 1} (${role.label})`;
    if (nama.length < 2) errors.push(`${label}: nama/IGN wajib diisi.`);
    if ((mlid.match(/\d/g) || []).length < 5) errors.push(`${label}: ID MLBB wajib diisi.`);
    if (!NIK_RE.test(nik)) errors.push(`${label}: NIK harus 16 digit angka.`);
    const age = ageFrom(lahir);
    if (age === null) errors.push(`${label}: tanggal lahir wajib diisi.`);
    else if (age < 16) errors.push(`${label}: usia minimal 16 tahun.`);
    if (!kk) errors.push(`${label}: foto KK/KTP wajib diunggah.`);
  });

  const consents = {
    followIg: isChecked(body.followIg),
    usia16: isChecked(body.usia16),
    setujuSk: isChecked(body.setujuSk)
  };
  if (!consents.followIg) errors.push('Centang konfirmasi follow Instagram.');
  if (!consents.usia16) errors.push('Centang konfirmasi usia 16+.');
  if (!consents.setujuSk) errors.push('Centang persetujuan SK.');

  if (errors.length) throw new ValidationError(errors.join(' '));

  // Simpan file & data
  const id = newRegistrationId();
  const folder = path.join(UPLOAD_DIR, id);
  fs.mkdirSync(folder, { recursive: true });

  const keepFile = (file, name) => {
    if (!file) return null;
    const ext = path.extname(file.path).toLowerCase();
    const fileName = `${name}${ext}`;
    fs.renameSync(file.path, path.join(folder, fileName));
    return fileName;
  };

  const igProofFile = keepFile(igProof, 'bukti-follow-instagram');

  const players = ROLES.map((role, index) => {
    const p = playersInput[index] || {};
    const kk = (files[`kk_${role.key}`] || [])[0];
    const filled = Boolean(
      String(p.nama || '').trim() ||
        String(p.mlid || '').trim() ||
        String(p.nik || '').trim() ||
        String(p.lahir || '').trim() ||
        kk
    );
    if (!filled) return { role: role.key, label: role.label, filled: false };
    return {
      role: role.key,
      label: role.label,
      filled: true,
      nama: String(p.nama || '').trim(),
      mlid: String(p.mlid || '').trim(),
      nik: String(p.nik || '').trim(),
      lahir: String(p.lahir || '').trim(),
      kkFile: keepFile(kk, `player-${index + 1}-${role.key}-kk`)
    };
  });

  // Bersihkan sisa file sementara
  cleanupTempFiles(req);

  const record = {
    id,
    createdAt: new Date().toISOString(),
    team: { namaTim, namaKapten, namaLengkap, alamat, hp, ig: igRaw ? `@${igRaw}` : '' },
    players,
    files: { igProof: igProofFile },
    consents
  };

  fs.writeFileSync(path.join(REG_DIR, `${id}.json`), JSON.stringify(record, null, 2));
  return record;
}

/* ------------------------------------------------------------
 * Baca data pendaftar
 * ---------------------------------------------------------- */

function loadRegistrations() {
  return fs
    .readdirSync(REG_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(REG_DIR, f), 'utf8')))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

function loadRegistration(id) {
  if (!/^BD-[0-9A-Z-]+$/.test(String(id))) return null;
  const file = path.join(REG_DIR, `${id}.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/* ------------------------------------------------------------
 * Export Excel
 * ---------------------------------------------------------- */

async function buildWorkbook(items) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Bajang Deso';
  wb.created = new Date();

  const ws = wb.addWorksheet('Pendaftar');
  ws.columns = [
    { header: 'No', key: 'no', width: 6 },
    { header: 'ID Pendaftaran', key: 'id', width: 18 },
    { header: 'Waktu Daftar', key: 'createdAt', width: 20 },
    { header: 'Nama Tim', key: 'team', width: 22 },
    { header: 'Kapten', key: 'captain', width: 20 },
    { header: 'Nama Lengkap', key: 'fullName', width: 24 },
    { header: 'Alamat', key: 'address', width: 32 },
    { header: 'No HP/WA', key: 'phone', width: 16 },
    { header: 'Instagram', key: 'ig', width: 16 },
    { header: 'Role', key: 'role', width: 12 },
    { header: 'Nama / IGN', key: 'player', width: 20 },
    { header: 'ID MLBB', key: 'mlid', width: 18 },
    { header: 'NIK', key: 'nik', width: 20 },
    { header: 'Tanggal Lahir', key: 'birth', width: 14 },
    { header: 'Usia', key: 'age', width: 7 },
    { header: 'File KK/KTP', key: 'kk', width: 30 },
    { header: 'Bukti Follow IG', key: 'igProof', width: 30 }
  ];
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: 'A1', to: 'Q1' };

  let no = 0;
  for (const reg of items) {
    const players = (reg.players || []).filter((p) => p.filled);
    const rows = players.length ? players : [{}];
    for (const p of rows) {
      no += 1;
      ws.addRow({
        no,
        id: reg.id,
        createdAt: new Date(reg.createdAt).toLocaleString('id-ID'),
        team: reg.team.namaTim,
        captain: reg.team.namaKapten,
        fullName: reg.team.namaLengkap || '-',
        address: reg.team.alamat || '-',
        phone: reg.team.hp,
        ig: reg.team.ig || '-',
        role: p.label || '-',
        player: p.nama || '-',
        mlid: p.mlid || '-',
        nik: p.nik || '-',
        birth: p.lahir || '-',
        age: p.lahir ? ageFrom(p.lahir) : '',
        kk: p.kkFile ? `${reg.id}/${p.kkFile}` : '-',
        igProof: reg.files?.igProof ? `${reg.id}/${reg.files.igProof}` : '-'
      });
    }
  }
  return wb;
}

async function sendWorkbook(res, items, filename) {
  const wb = await buildWorkbook(items);
  const buffer = await wb.xlsx.writeBuffer();
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(Buffer.from(buffer));
}

/* ------------------------------------------------------------
 * CORS (kalau frontend dihosting terpisah dari server)
 * ---------------------------------------------------------- */

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
  }
  next();
});

/* ------------------------------------------------------------
 * Rate limit sederhana untuk endpoint pendaftaran
 * ---------------------------------------------------------- */

const rateHits = new Map();
function rateLimit(req, res, next) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const arr = (rateHits.get(ip) || []).filter((t) => now - t < windowMs);
  if (arr.length >= 10) {
    return res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.' });
  }
  arr.push(now);
  rateHits.set(ip, arr);
  next();
}

/* ------------------------------------------------------------
 * Route: pendaftaran
 * ---------------------------------------------------------- */

app.post('/api/registrations', rateLimit, (req, res) => {
  uploadFields(req, res, (err) => {
    if (err) {
      cleanupTempFiles(req);
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? `Ukuran file maksimal ${MAX_FILE_MB} MB.`
          : err.code === 'LIMIT_FILE_COUNT'
            ? 'Terlalu banyak file.'
            : err.message || 'Upload gagal.';
      return res.status(400).json({ error: message });
    }
    try {
      const record = saveRegistration(req);
      res.status(201).json({ ok: true, id: record.id });
    } catch (e) {
      cleanupTempFiles(req);
      if (e instanceof ValidationError) return res.status(400).json({ error: e.message });
      console.error(e);
      res.status(500).json({ error: 'Terjadi kesalahan di server.' });
    }
  });
});

/* ------------------------------------------------------------
 * Route: admin
 * ---------------------------------------------------------- */

app.post('/api/admin/login', express.json({ limit: '10kb' }), (req, res) => {
  const password = String(req.body?.password || '');
  if (!safeEqual(password, ADMIN_PASSWORD)) {
    return res.status(401).json({ error: 'Password salah.' });
  }
  const expires = Date.now() + SESSION_HOURS * 60 * 60 * 1000;
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.setHeader(
    'Set-Cookie',
    `bd_admin=${adminToken(expires)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_HOURS * 60 * 60}${secure ? '; Secure' : ''}`
  );
  res.json({ ok: true });
});

app.post('/api/admin/logout', (req, res) => {
  res.setHeader('Set-Cookie', 'bd_admin=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
  res.json({ ok: true });
});

app.get('/api/admin/me', requireAdmin, (req, res) => res.json({ ok: true }));

app.get('/api/admin/registrations', requireAdmin, (req, res) => {
  const items = loadRegistrations();
  res.json({ count: items.length, items });
});

app.get('/api/admin/export.xlsx', requireAdmin, async (req, res, next) => {
  try {
    await sendWorkbook(res, loadRegistrations(), 'pendaftar-bajang-deso.xlsx');
  } catch (e) {
    next(e);
  }
});

app.get('/api/admin/registrations/:id/export.xlsx', requireAdmin, async (req, res, next) => {
  try {
    const reg = loadRegistration(req.params.id);
    if (!reg) return res.status(404).json({ error: 'Pendaftaran tidak ditemukan.' });
    await sendWorkbook(res, [reg], `pendaftaran-${reg.id}.xlsx`);
  } catch (e) {
    next(e);
  }
});

app.get('/admin/files/:id/:file', requireAdmin, (req, res) => {
  const id = path.basename(String(req.params.id));
  const file = path.basename(String(req.params.file));
  if (!/^BD-[0-9A-Z-]+$/.test(id)) return res.status(400).json({ error: 'ID tidak valid.' });
  const filePath = path.join(UPLOAD_DIR, id, file);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File tidak ditemukan.' });
  res.sendFile(filePath);
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'admin.html'));
});

/* ------------------------------------------------------------
 * Static site
 * ---------------------------------------------------------- */

app.use('/assets', express.static(path.join(ROOT, 'assets'), { fallthrough: false }));
app.get('/', (req, res) => res.sendFile(path.join(ROOT, 'index.html')));
app.get('/daftar.html', (req, res) => res.sendFile(path.join(ROOT, 'daftar.html')));

app.use((req, res) => res.status(404).send('Halaman tidak ditemukan.'));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Terjadi kesalahan di server.' });
});

app.listen(PORT, () => {
  console.log(`\nBajang Deso server jalan di http://localhost:${PORT}`);
  console.log(`Admin: http://localhost:${PORT}/admin\n`);
});
