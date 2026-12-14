/**
 * Express app Turnamen MLBB Bajang Deso.
 * Dipakai di dua tempat:
 *  - api/[...path].js  -> Vercel Function (semua endpoint /api/*)
 *  - server/server.js  -> server lokal / VPS
 */
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import ExcelJS from 'exceljs';
import { storage } from './storage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const MAX_FILE_MB = Number(process.env.MAX_FILE_MB || 5);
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
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `BD-${ymd}-${rand}`;
}

const EXT_BY_MIME = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf'
};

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
  if (!token || !ADMIN_PASSWORD) return false;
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

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: 30, fields: 30 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      return cb(new Error('Tipe file harus JPG, PNG, WEBP, atau PDF.'));
    }
    cb(null, true);
  }
});

const uploadFields = upload.fields([
  { name: 'igProof', maxCount: 3 },
  ...ROLES.map((role) => ({ name: `kk_${role.key}`, maxCount: 5 }))
]);

async function saveRegistration(req) {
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

  const igProofs = files.igProof || [];
  if (!igProofs.length) errors.push('Screenshot bukti follow Instagram wajib diunggah.');

  ROLES.forEach((role, index) => {
    const p = playersInput[index] || {};
    const nama = String(p.nama || '').trim();
    const mlid = String(p.mlid || '').trim();
    const nik = String(p.nik || '').trim();
    const lahir = String(p.lahir || '').trim();
    const kkFiles = files[`kk_${role.key}`] || [];
    const used = Boolean(nama || mlid || nik || lahir || kkFiles.length);

    if (role.optional && !used) return;

    const label = `Player ${index + 1} (${role.label})`;
    if (nama.length < 2) errors.push(`${label}: nama/IGN wajib diisi.`);
    if ((mlid.match(/\d/g) || []).length < 5) errors.push(`${label}: ID MLBB wajib diisi.`);
    if (!NIK_RE.test(nik)) errors.push(`${label}: NIK harus 16 digit angka.`);
    const age = ageFrom(lahir);
    if (age === null) errors.push(`${label}: tanggal lahir wajib diisi.`);
    else if (age < 16) errors.push(`${label}: usia minimal 16 tahun.`);
    if (!kkFiles.length) errors.push(`${label}: foto KK/KTP wajib diunggah.`);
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

  // Simpan lampiran + data
  const id = newRegistrationId();

  const keepFiles = async (fileList, name) => {
    const saved = [];
    for (let i = 0; i < fileList.length; i += 1) {
      const file = fileList[i];
      const ext = EXT_BY_MIME[file.mimetype] || path.extname(file.originalname).toLowerCase() || '.bin';
      const fileName = `${name}-${i + 1}${ext}`;
      await storage.saveUpload(file.buffer, `${id}/${fileName}`, file.mimetype);
      saved.push(fileName);
    }
    return saved;
  };

  const igProofFiles = await keepFiles(igProofs, 'bukti-follow-instagram');

  const players = [];
  for (let index = 0; index < ROLES.length; index += 1) {
    const role = ROLES[index];
    const p = playersInput[index] || {};
    const kkFiles = files[`kk_${role.key}`] || [];
    const filled = Boolean(
      String(p.nama || '').trim() ||
        String(p.mlid || '').trim() ||
        String(p.nik || '').trim() ||
        String(p.lahir || '').trim() ||
        kkFiles.length
    );
    if (!filled) {
      players.push({ role: role.key, label: role.label, filled: false });
      continue;
    }
    players.push({
      role: role.key,
      label: role.label,
      filled: true,
      nama: String(p.nama || '').trim(),
      mlid: String(p.mlid || '').trim(),
      nik: String(p.nik || '').trim(),
      lahir: String(p.lahir || '').trim(),
      kkFiles: await keepFiles(kkFiles, `player-${index + 1}-${role.key}-kk`)
    });
  }

  const record = {
    id,
    createdAt: new Date().toISOString(),
    team: { namaTim, namaKapten, namaLengkap, alamat, hp, ig: igRaw ? `@${igRaw}` : '' },
    players,
    files: { igProofs: igProofFiles },
    consents
  };

  await storage.saveRegistration(record);
  return record;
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
        kk: (p.kkFiles || []).map((f) => `${reg.id}/${f}`).join(', ') || '-',
        igProof: (reg.files?.igProofs || []).map((f) => `${reg.id}/${f}`).join(', ') || '-'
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
  uploadFields(req, res, async (err) => {
    if (err) {
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? `Ukuran file maksimal ${MAX_FILE_MB} MB.`
          : err.code === 'LIMIT_FILE_COUNT'
            ? 'Terlalu banyak file.'
            : err.message || 'Upload gagal.';
      return res.status(400).json({ error: message });
    }
    try {
      const record = await saveRegistration(req);
      res.status(201).json({ ok: true, id: record.id });
    } catch (e) {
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
  if (!ADMIN_PASSWORD) {
    return res.status(500).json({ error: 'ADMIN_PASSWORD belum diatur di server.' });
  }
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

app.get('/api/admin/registrations', requireAdmin, async (req, res) => {
  const items = await storage.listRegistrations();
  res.json({ count: items.length, items });
});

app.get('/api/admin/export.xlsx', requireAdmin, async (req, res) => {
  await sendWorkbook(res, await storage.listRegistrations(), 'pendaftar-bajang-deso.xlsx');
});

app.get('/api/admin/registrations/:id/export.xlsx', requireAdmin, async (req, res) => {
  const id = String(req.params.id);
  if (!/^BD-[0-9A-Z-]+$/.test(id)) return res.status(400).json({ error: 'ID tidak valid.' });
  const reg = await storage.getRegistration(id);
  if (!reg) return res.status(404).json({ error: 'Pendaftaran tidak ditemukan.' });
  await sendWorkbook(res, [reg], `pendaftaran-${reg.id}.xlsx`);
});

app.get('/api/admin/files/:id/:file', requireAdmin, async (req, res) => {
  const id = path.basename(String(req.params.id));
  const file = path.basename(String(req.params.file));
  if (!/^BD-[0-9A-Z-]+$/.test(id)) return res.status(400).json({ error: 'ID tidak valid.' });
  const data = await storage.readUpload(`${id}/${file}`);
  if (!data) return res.status(404).json({ error: 'File tidak ditemukan.' });
  res.setHeader('Content-Type', data.contentType);
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.send(data.buffer);
});

/* ------------------------------------------------------------
 * Static site (hanya untuk server lokal; di Vercel diurus CDN)
 * ---------------------------------------------------------- */

if (!process.env.VERCEL) {
  app.use('/assets', express.static(path.join(ROOT, 'assets'), { fallthrough: false }));
  app.get('/', (req, res) => res.sendFile(path.join(ROOT, 'index.html')));
  app.get('/daftar.html', (req, res) => res.sendFile(path.join(ROOT, 'daftar.html')));
  app.get(['/admin', '/admin.html'], (req, res) => res.sendFile(path.join(ROOT, 'admin.html')));
}

app.use((req, res) => {
  if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
  res.status(404).send('Halaman tidak ditemukan.');
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Terjadi kesalahan di server.' });
});

export default app;
export { PORT };
