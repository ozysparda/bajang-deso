/**
 * Lapisan penyimpanan Bajang Deso.
 *
 * - Di Vercel: memakai Vercel Blob (env BLOB_READ_WRITE_TOKEN tersedia otomatis
 *   setelah Blob store dihubungkan ke project).
 * - Di lokal / VPS: memakai folder server/data.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { put, list, get } from '@vercel/blob';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const TOKEN = process.env.BLOB_READ_WRITE_TOKEN;
const STORE_ID = process.env.BLOB_STORE_ID;

// Di Vercel: BLOB_STORE_ID + OIDC (otomatis) atau BLOB_READ_WRITE_TOKEN.
// Di lokal / VPS: tidak ada keduanya -> pakai folder server/data.
export const usingBlob = Boolean(TOKEN || STORE_ID);
const blobOptions = TOKEN ? { token: TOKEN } : {};

const MIME_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf'
};

async function readBlob(pathname) {
  const result = await get(pathname, { access: 'private', ...blobOptions });
  if (!result) return null;
  return Buffer.from(await new Response(result.stream).arrayBuffer());
}

function contentTypeOf(filePath) {
  return MIME_BY_EXT[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

export const storage = {
  async saveUpload(buffer, pathname, contentType) {
    if (usingBlob) {
      await put(`uploads/${pathname}`, buffer, {
        access: 'private',
        contentType,
        addRandomSuffix: false,
        token: TOKEN
      });
      return;
    }
    const file = path.join(DATA_DIR, 'uploads', pathname);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, buffer);
  },

  async readUpload(pathname) {
    if (usingBlob) {
      const buffer = await readBlob(`uploads/${pathname}`);
      return buffer ? { buffer, contentType: contentTypeOf(pathname) } : null;
    }
    const file = path.join(DATA_DIR, 'uploads', pathname);
    if (!fs.existsSync(file)) return null;
    return { buffer: fs.readFileSync(file), contentType: contentTypeOf(pathname) };
  },

  async saveRegistration(record) {
    const body = JSON.stringify(record, null, 2);
    if (usingBlob) {
      await put(`registrations/${record.id}.json`, body, {
        access: 'private',
        contentType: 'application/json',
        addRandomSuffix: false,
        token: TOKEN
      });
      return;
    }
    const dir = path.join(DATA_DIR, 'registrations');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${record.id}.json`), body);
  },

  async getRegistration(id) {
    if (usingBlob) {
      const buffer = await readBlob(`registrations/${id}.json`);
      return buffer ? JSON.parse(buffer.toString('utf8')) : null;
    }
    const file = path.join(DATA_DIR, 'registrations', `${id}.json`);
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  },

  async listRegistrations() {
    if (usingBlob) {
      const { blobs } = await list({ prefix: 'registrations/', token: TOKEN });
      const records = [];
      for (const blob of blobs) {
        const buffer = await readBlob(blob.pathname);
        if (buffer) records.push(JSON.parse(buffer.toString('utf8')));
      }
      return records.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    }
    const dir = path.join(DATA_DIR, 'registrations');
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
};
