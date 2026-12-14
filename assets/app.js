/* ==========================================================================
   Bajang Deso - logika pendaftaran Turnamen MLBB
   Halaman: daftar.html
   ========================================================================== */

const CONFIG = {
  // Nomor WhatsApp panitia (format internasional, tanpa "+" dan spasi)
  cpWhatsApp: '6282235337915',
  // Usia minimal peserta
  minAge: 16,
};

const ROLES = [
  { key: 'jungler', label: 'Jungler', num: 1 },
  { key: 'roamer', label: 'Roamer', num: 2 },
  { key: 'mid', label: 'Mid Lane', num: 3 },
  { key: 'exp', label: 'EXP Lane', num: 4 },
  { key: 'gold', label: 'Gold Lane', num: 5 },
  { key: 'cadangan', label: 'Cadangan', num: 6, optional: true },
];

const byId = (id) => document.getElementById(id);

/* ---------- Render roster ---------- */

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
          <label for="${id}-lahir">Tanggal Lahir${star}${note}</label>
          <input id="${id}-lahir" data-field="lahir" type="date" />
        </div>
      </div>
      <p class="error" role="alert"></p>
    </article>`;
}

function toISODate(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function maxBirthDate() {
  const d = new Date();
  d.setFullYear(d.getFullYear() - CONFIG.minAge);
  return toISODate(d);
}

function formatDate(iso) {
  if (!iso) return '-';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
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

function normalizeIg(value) {
  const v = value.trim();
  if (!v) return '';
  return v.startsWith('@') ? v : `@${v}`;
}

/* ---------- Init halaman ---------- */

const form = byId('formPendaftaran');

if (form) {
  const rosterEl = byId('roster');
  rosterEl.innerHTML = ROLES.map(playerTemplate).join('');

  const maxDate = maxBirthDate();
  rosterEl.querySelectorAll('input[type="date"]').forEach((el) => {
    el.max = maxDate;
  });

  form.addEventListener('submit', onSubmit);
  form.addEventListener('input', clearFieldError);
  form.addEventListener('change', clearFieldError);
}

/* ---------- Validasi ---------- */

function markInvalid(input) {
  input.classList.add('invalid');
  input.setAttribute('aria-invalid', 'true');
  const err = input.closest('.field')?.querySelector('.error');
  if (err) err.textContent = 'Wajib diisi / tidak valid.';
}

function clearFieldError(e) {
  const t = e.target;
  if (!t.classList || !t.classList.contains('invalid')) return;
  t.classList.remove('invalid');
  t.removeAttribute('aria-invalid');
  const err = t.closest('.field')?.querySelector('.error');
  if (err) err.textContent = '';
  const row = t.closest('.player');
  if (row) row.querySelector('.error').textContent = '';
  const consentErr = document.querySelector('[data-error-for="persetujuan"]');
  if (consentErr && t.type === 'checkbox') consentErr.textContent = '';
}

function clearErrors() {
  form.querySelectorAll('.invalid').forEach((el) => el.classList.remove('invalid'));
  form.querySelectorAll('[aria-invalid="true"]').forEach((el) => el.removeAttribute('aria-invalid'));
  form.querySelectorAll('.error').forEach((el) => { el.textContent = ''; });
  byId('formStatus').textContent = '';
}

function validate() {
  const problems = []; // elemen pertama yang perlu difokuskan

  const namaTim = byId('namaTim');
  if (namaTim.value.trim().length < 3) {
    markInvalid(namaTim);
    namaTim.closest('.field').querySelector('.error').textContent = 'Nama tim minimal 3 karakter.';
    problems.push(namaTim);
  }

  const kapten = byId('namaKapten');
  if (kapten.value.trim().length < 2) {
    markInvalid(kapten);
    kapten.closest('.field').querySelector('.error').textContent = 'Nama kapten wajib diisi.';
    problems.push(kapten);
  }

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
    const anyFilled = nama.value.trim() || mlid.value.trim() || lahir.value;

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

    if (msgs.length) {
      row.querySelector('.error').textContent = `${role.label}: ${msgs.join(' · ')}.`;
    }
  });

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

/* ---------- Kumpulkan data & pesan ---------- */

function collect() {
  const players = ROLES.map((role) => {
    const row = document.querySelector(`[data-role="${role.key}"]`);
    return {
      role,
      nama: row.querySelector('[data-field="nama"]').value.trim(),
      id: row.querySelector('[data-field="id"]').value.trim(),
      lahir: row.querySelector('[data-field="lahir"]').value,
      filled: Boolean(
        row.querySelector('[data-field="nama"]').value.trim() ||
        row.querySelector('[data-field="id"]').value.trim() ||
        row.querySelector('[data-field="lahir"]').value
      ),
    };
  });

  return {
    team: {
      namaTim: byId('namaTim').value.trim(),
      namaKapten: byId('namaKapten').value.trim(),
      hp: byId('hpKapten').value.trim(),
      ig: normalizeIg(byId('igKapten').value),
    },
    players,
  };
}

function buildMessage(data) {
  const lines = [];
  lines.push('⚔️ *PENDAFTARAN TURNAMEN MLBB BAJANG DESO* ⚔️', '');
  lines.push('*DATA TIM*');
  lines.push(`Nama Tim : ${data.team.namaTim}`);
  lines.push(`Kapten   : ${data.team.namaKapten}`);
  lines.push(`No HP/WA : ${data.team.hp}`);
  if (data.team.ig) lines.push(`Instagram: ${data.team.ig}`);
  lines.push('', '*ROSTER TIM*');

  data.players.forEach((p) => {
    if (p.role.optional && !p.filled) return;
    lines.push(`${p.role.num}. ${p.role.label}${p.role.optional ? ' (opsional)' : ''}`);
    lines.push(`   • Nama/IGN : ${p.nama}`);
    lines.push(`   • ID MLBB  : ${p.id}`);
    lines.push(`   • Lahir    : ${formatDate(p.lahir)}`);
  });

  lines.push('', '*KONFIRMASI*');
  lines.push('✅ Follow @bajang.deso & @tonydamara');
  lines.push('✅ Semua player minimal 16 tahun');
  lines.push('✅ Setuju SK & jadwal turnamen');
  lines.push('', '📎 Foto KTP/KK setiap player saya kirim setelah pesan ini.');
  return lines.join('\n');
}

/* ---------- Submit ---------- */

function onSubmit(e) {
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

  const text = buildMessage(collect());
  const waUrl = `https://wa.me/${CONFIG.cpWhatsApp}?text=${encodeURIComponent(text)}`;

  byId('ringkasan').textContent = text;
  byId('waLink').href = waUrl;
  byId('hasil').hidden = false;
  byId('hasil').scrollIntoView({ behavior: 'smooth', block: 'start' });

  window.open(waUrl, '_blank', 'noopener');
}

/* ---------- Aksi hasil ---------- */

const btnSalin = byId('btnSalin');
if (btnSalin) {
  btnSalin.addEventListener('click', async () => {
    const text = byId('ringkasan').textContent;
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

const btnUnduh = byId('btnUnduh');
if (btnUnduh) {
  btnUnduh.addEventListener('click', () => {
    const text = byId('ringkasan').textContent;
    const team = byId('namaTim').value.trim() || 'tim';
    const slug = team.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tim';
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pendaftaran-bajang-deso-${slug}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });
}
