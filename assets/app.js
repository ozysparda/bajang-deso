/* ==========================================================================
   Bajang Deso - pendaftaran Turnamen MLBB
   Halaman: daftar.html (form) + penanda timeline jadwal
   ========================================================================== */

const CONFIG = {
  // URL server pendaftaran. Kosongkan kalau halaman dibuka dari server yang sama.
  // Contoh kalau frontend di Vercel dan server terpisah: 'https://api.bajangdeso.id'
  apiBase: '',
  minAge: 16,
  maxFileMB: 5,
  allowedFileTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
};

// Bulan & tahun turnamen untuk penanda timeline. null = pakai bulan berjalan.
const EVENT = { month: null, year: null };

const ROLES = [
  { key: 'jungler', label: 'Jungler', num: 1 },
  { key: 'roamer', label: 'Roamer', num: 2 },
  { key: 'mid', label: 'Mid Lane', num: 3 },
  { key: 'exp', label: 'EXP Lane', num: 4 },
  { key: 'gold', label: 'Gold Lane', num: 5 },
  { key: 'cadangan', label: 'Cadangan', num: 6, optional: true },
];

const byId = (id) => document.getElementById(id);

/* ----------------------------------------------------------
   Util tanggal
   ---------------------------------------------------------- */

function toISODate(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function maxBirthDate() {
  const d = new Date();
  d.setFullYear(d.getFullYear() - CONFIG.minAge);
  return toISODate(d);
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

/* ----------------------------------------------------------
   Render roster
   ---------------------------------------------------------- */

function playerTemplate(role) {
  const id = `p-${role.key}`;
  const star = role.optional ? '' : ' <span class="req" aria-hidden="true">*</span>';
  const note = role.optional ? ' <span class="opt">(opsional)</span>' : '';

  return `
    <article class="player${role.optional ? ' player-optional' : ''}" data-role="${role.key}">
      <header class="player-head">
        <span class="role-badge">${role.label}</span>
        <span class="player-num">Player ${role.num}${role.optional ? ' · opsional' : ''}</span>
      </header>
      <div class="player-grid">
        <div class="field">
          <label for="${id}-nama">Nama / IGN${star}</label>
          <input id="${id}-nama" data-field="nama" type="text" maxlength="40" autocomplete="off" placeholder="Contoh: Tony" />
        </div>
        <div class="field">
          <label for="${id}-id">ID MLBB${star}</label>
          <input id="${id}-id" data-field="id" type="text" inputmode="numeric" maxlength="24" placeholder="123456789 (1234)" />
        </div>
        <div class="field">
          <label for="${id}-lahir">Tanggal Lahir${star}</label>
          <input id="${id}-lahir" data-field="lahir" type="date" />
        </div>
      </div>
      <div class="player-grid player-grid-extra">
        <div class="field">
          <label for="${id}-nik">NIK${star}</label>
          <input id="${id}-nik" data-field="nik" type="text" inputmode="numeric" maxlength="16" placeholder="16 digit angka" />
        </div>
        <div class="field">
          <label for="${id}-kk">Foto KK / KTP${star}${note}</label>
          <input id="${id}-kk" data-field="kk" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" />
          <p class="hint">JPG/PNG/WEBP/PDF, maks ${CONFIG.maxFileMB} MB.</p>
        </div>
      </div>
      <p class="error" role="alert"></p>
    </article>`;
}

const form = byId('formPendaftaran');
const rosterEl = byId('roster');

if (rosterEl) {
  rosterEl.innerHTML = ROLES.map(playerTemplate).join('');
  const maxDate = maxBirthDate();
  rosterEl.querySelectorAll('input[type="date"]').forEach((el) => {
    el.max = maxDate;
  });
}

/* ----------------------------------------------------------
   Timeline jadwal: tandai posisi hari ini
   ---------------------------------------------------------- */

const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function formatTanggal(d) {
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

function initTimeline() {
  const timeline = byId('timeline');
  if (!timeline) return;

  const now = new Date();
  const month = Number.isInteger(EVENT.month) ? EVENT.month - 1 : now.getMonth();
  const year = Number.isInteger(EVENT.year) ? EVENT.year : now.getFullYear();
  const start = new Date(year, month, 15);
  const end = new Date(year, month, 31, 23, 59);
  const statusEl = byId('timelineStatus');

  const items = [...timeline.querySelectorAll('.tl-item')];
  let activeItem = null;

  items.forEach((item) => {
    const nums = (item.querySelector('.tl-date')?.textContent || '').match(/\d+/g)?.map(Number) || [];
    const from = nums[0];
    const to = nums[1] ?? nums[0];
    if (!from) return;
    const itemStart = new Date(year, month, from);
    const itemEnd = new Date(year, month, to, 23, 59);
    item.classList.remove('is-past', 'is-today', 'is-upcoming');

    if (now > itemEnd) item.classList.add('is-past');
    else if (now < itemStart) item.classList.add('is-upcoming');
    else {
      item.classList.add('is-today');
      activeItem = item;
    }
  });

  if (activeItem && !activeItem.querySelector('.tl-now')) {
    const badge = document.createElement('span');
    badge.className = 'tl-now';
    badge.textContent = 'Sekarang';
    activeItem.querySelector('.tl-head')?.append(badge);
  }

  if (statusEl) {
    if (now < start) {
      statusEl.textContent = `Hari ini ${formatTanggal(now)} · Turnamen dimulai ${formatTanggal(start)}`;
    } else if (now > end) {
      statusEl.textContent = `Turnamen selesai · ${formatTanggal(start)} – ${formatTanggal(end)}`;
    } else {
      const title = activeItem?.querySelector('h3')?.textContent?.trim();
      statusEl.textContent = `Hari ini ${formatTanggal(now)} · Sedang berlangsung${title ? `: ${title}` : ''}`;
    }
  }
}

initTimeline();

/* ----------------------------------------------------------
   Validasi form
   ---------------------------------------------------------- */

function markInvalid(input) {
  input.classList.add('invalid');
  input.setAttribute('aria-invalid', 'true');
  const err = input.closest('.field')?.querySelector('.error');
  if (err) err.textContent = 'Wajib diisi / tidak valid.';
}

function clearFieldError(e) {
  const t = e.target;
  if (!t.classList || !t.classList.contains('invalid')) {
    const row = t.closest?.('.player');
    if (!row) return;
  }
  if (t.classList) {
    t.classList.remove('invalid');
    t.removeAttribute('aria-invalid');
  }
  const err = t.closest?.('.field')?.querySelector('.error');
  if (err) err.textContent = '';
  const row = t.closest?.('.player');
  if (row) row.querySelector('.error').textContent = '';
  const consentErr = document.querySelector('[data-error-for="persetujuan"]');
  if (consentErr && (t.type === 'checkbox' || t.type === 'file')) consentErr.textContent = '';
}

function clearErrors() {
  form.querySelectorAll('.invalid').forEach((el) => el.classList.remove('invalid'));
  form.querySelectorAll('[aria-invalid="true"]').forEach((el) => el.removeAttribute('aria-invalid'));
  form.querySelectorAll('.error').forEach((el) => { el.textContent = ''; });
  byId('formStatus').textContent = '';
}

function fileError(file) {
  if (!file) return '';
  if (!CONFIG.allowedFileTypes.includes(file.type)) return 'format harus JPG, PNG, WEBP, atau PDF';
  if (file.size > CONFIG.maxFileMB * 1024 * 1024) return `ukuran maksimal ${CONFIG.maxFileMB} MB`;
  return '';
}

function validate() {
  const problems = [];

  const requiredText = (id, min, message) => {
    const el = byId(id);
    if (el.value.trim().length < min) {
      markInvalid(el);
      el.closest('.field').querySelector('.error').textContent = message;
      problems.push(el);
    }
  };

  requiredText('namaTim', 3, 'Nama tim minimal 3 karakter.');
  requiredText('namaKapten', 2, 'Nama kapten wajib diisi.');
  requiredText('namaLengkap', 3, 'Nama lengkap wajib diisi (sesuai KTP/KK).');
  requiredText('alamat', 5, 'Alamat wajib diisi.');

  const hp = byId('hpKapten');
  const hpNorm = hp.value.replace(/[\s-]/g, '');
  if (!/^(\+62|62|0)8\d{8,12}$/.test(hpNorm)) {
    markInvalid(hp);
    hp.closest('.field').querySelector('.error').textContent = 'Nomor HP tidak valid. Contoh: 082235337915';
    problems.push(hp);
  }

  ROLES.forEach((role) => {
    const row = document.querySelector(`[data-role="${role.key}"]`);
    const nama = row.querySelector('[data-field="nama"]');
    const mlid = row.querySelector('[data-field="id"]');
    const lahir = row.querySelector('[data-field="lahir"]');
    const nik = row.querySelector('[data-field="nik"]');
    const kk = row.querySelector('[data-field="kk"]');
    const anyFilled = nama.value.trim() || mlid.value.trim() || lahir.value || nik.value.trim() || kk.files.length;

    if (role.optional && !anyFilled) return;

    const msgs = [];

    if (nama.value.trim().length < 2) {
      markInvalid(nama);
      msgs.push('Nama/IGN wajib diisi');
      problems.push(nama);
    }

    const digitCount = (mlid.value.match(/\d/g) || []).length;
    if (digitCount < 5) {
      markInvalid(mlid);
      msgs.push('ID MLBB wajib diisi (contoh: 123456789 (1234))');
      problems.push(mlid);
    }

    if (!lahir.value) {
      markInvalid(lahir);
      msgs.push('tanggal lahir wajib diisi');
      problems.push(lahir);
    } else {
      const age = ageFrom(lahir.value);
      if (age === null || age < CONFIG.minAge) {
        markInvalid(lahir);
        msgs.push(`usia minimal ${CONFIG.minAge} tahun`);
        problems.push(lahir);
      }
    }

    if (!/^\d{16}$/.test(nik.value.trim())) {
      markInvalid(nik);
      msgs.push('NIK harus 16 digit angka');
      problems.push(nik);
    }

    if (!kk.files.length) {
      markInvalid(kk);
      msgs.push('foto KK/KTP wajib diunggah');
      problems.push(kk);
    } else {
      const fe = fileError(kk.files[0]);
      if (fe) {
        markInvalid(kk);
        msgs.push(`KK/KTP: ${fe}`);
        problems.push(kk);
      }
    }

    if (msgs.length) {
      row.querySelector('.error').textContent = `${role.label}: ${msgs.join(' · ')}.`;
    }
  });

  const igProof = byId('igProof');
  const igFile = igProof.files[0];
  const igErr = igProof.closest('.field').querySelector('.error');
  if (!igFile) {
    markInvalid(igProof);
    igErr.textContent = 'Screenshot bukti follow wajib diunggah.';
    problems.push(igProof);
  } else {
    const fe = fileError(igFile);
    if (fe) {
      markInvalid(igProof);
      igErr.textContent = `Bukti follow: ${fe}.`;
      problems.push(igProof);
    }
  }

  const consents = [
    ['followIg', 'centang konfirmasi follow Instagram'],
    ['usia16', 'centang konfirmasi usia 16+'],
    ['setujuSk', 'centang persetujuan SK'],
  ];
  let consentOk = true;
  consents.forEach(([id]) => {
    const cb = byId(id);
    if (!cb.checked) {
      consentOk = false;
      cb.closest('.check').classList.add('invalid');
      problems.push(cb);
    }
  });
  if (!consentOk) {
    document.querySelector('[data-error-for="persetujuan"]').textContent = 'Semua konfirmasi wajib dicentang.';
  }

  return problems;
}

/* ----------------------------------------------------------
   Kumpulkan data & kirim ke server
   ---------------------------------------------------------- */

function collect() {
  const players = ROLES.map((role) => {
    const row = document.querySelector(`[data-role="${role.key}"]`);
    return {
      role: role.key,
      nama: row.querySelector('[data-field="nama"]').value.trim(),
      mlid: row.querySelector('[data-field="id"]').value.trim(),
      nik: row.querySelector('[data-field="nik"]').value.trim(),
      lahir: row.querySelector('[data-field="lahir"]').value,
      kkFile: row.querySelector('[data-field="kk"]').files[0] || null,
    };
  });

  return {
    team: {
      namaTim: byId('namaTim').value.trim(),
      namaKapten: byId('namaKapten').value.trim(),
      namaLengkap: byId('namaLengkap').value.trim(),
      alamat: byId('alamat').value.trim(),
      hp: byId('hpKapten').value.trim(),
      ig: byId('igKapten').value.trim(),
    },
    players,
    igProof: byId('igProof').files[0] || null,
  };
}

async function onSubmit(e) {
  e.preventDefault();
  clearErrors();

  const problems = validate();
  if (problems.length) {
    byId('formStatus').textContent = `Masih ada ${problems.length} data yang perlu dicek. Bagian bermasalah sudah ditandai merah.`;
    const first = problems[0];
    first.focus?.();
    first.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    return;
  }

  const data = collect();
  const fd = new FormData();
  fd.append('namaTim', data.team.namaTim);
  fd.append('namaKapten', data.team.namaKapten);
  fd.append('namaLengkap', data.team.namaLengkap);
  fd.append('alamat', data.team.alamat);
  fd.append('hpKapten', data.team.hp);
  fd.append('igKapten', data.team.ig);
  fd.append('players', JSON.stringify(data.players.map(({ role, nama, mlid, nik, lahir }) => ({ role, nama, mlid, nik, lahir }))));
  fd.append('followIg', byId('followIg').checked ? '1' : '');
  fd.append('usia16', byId('usia16').checked ? '1' : '');
  fd.append('setujuSk', byId('setujuSk').checked ? '1' : '');
  fd.append('igProof', data.igProof);
  data.players.forEach((p) => {
    if (p.kkFile) fd.append(`kk_${p.role}`, p.kkFile);
  });

  const btn = byId('btnKirim');
  btn.disabled = true;
  btn.dataset.label = btn.textContent;
  btn.textContent = 'Mengirim...';

  try {
    const res = await fetch(`${CONFIG.apiBase}/api/registrations`, { method: 'POST', body: fd });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(payload.error || `Gagal mengirim pendaftaran (HTTP ${res.status}).`);

    const teamName = data.team.namaTim;
    form.reset();
    showSuccess(payload.id, teamName);
  } catch (err) {
    console.error(err);
    byId('formStatus').textContent =
      err instanceof TypeError
        ? 'Tidak bisa menghubungi server pendaftaran. Cek koneksi internet atau hubungi panitia.'
        : err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = btn.dataset.label;
  }
}

function showSuccess(id, teamName) {
  byId('regId').textContent = id;
  byId('regTeam').textContent = teamName;
  const panel = byId('hasil');
  panel.hidden = false;
  panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ----------------------------------------------------------
   Init
   ---------------------------------------------------------- */

if (form) {
  form.addEventListener('submit', onSubmit);
  form.addEventListener('input', clearFieldError);
  form.addEventListener('change', clearFieldError);
}

const btnSalin = byId('btnSalin');
if (btnSalin) {
  btnSalin.addEventListener('click', async () => {
    const text = byId('regId').textContent;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    const original = btnSalin.textContent;
    btnSalin.textContent = 'Tersalin ✓';
    setTimeout(() => { btnSalin.textContent = original; }, 1600);
  });
}
