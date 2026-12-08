/* ==========================================================
   فضاء الطالب — دورات Oussama Sena
   الدخول بالهاتف + رمز يولّده المسيّر من اللوحة.
   كل القراءة تمرّ عبر الدالة student_portal في Supabase،
   فالطالب لا يصل إلى أي جدول مباشرة.
   ========================================================== */

/* ----------------------------------------------------------
   الإعدادات — نفس قيم script.js
   ---------------------------------------------------------- */
const PORTAL = {
  supabase: {
    url:            'https://ldqohbckqnmpvfglgdje.supabase.co',
    publishableKey: 'sb_publishable_lM5uJsvKJL0Ax1-uMAe4Jw_WyRwNFny'
  },
  whatsapp: '213558717245'
};

const KEY = 'portalSession';

const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

let toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

/* ==========================================================
   نداء الدالة
   ========================================================== */
async function callPortal(phone, code) {
  const { url, publishableKey } = PORTAL.supabase;
  const res = await fetch(url.replace(/\/$/, '') + '/rest/v1/rpc/student_portal', {
    method: 'POST',
    headers: {
      apikey: publishableKey,
      Authorization: 'Bearer ' + publishableKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ p_phone: phone, p_code: code })
  });
  if (!res.ok) throw new Error('HTTP ' + res.status + ' — ' + await res.text());
  return res.json();
}

/* ==========================================================
   الجلسة — تُحفظ محلياً حتى لا يعيد الطالب الدخول كل مرة
   ========================================================== */
function saveSession(phone, code, persist) {
  const store = persist ? localStorage : sessionStorage;
  try { store.setItem(KEY, JSON.stringify({ phone, code })); } catch (_) {}
}

function loadSession() {
  for (const store of [localStorage, sessionStorage]) {
    try {
      const raw = store.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
  }
  return null;
}

function clearSession() {
  try { localStorage.removeItem(KEY); } catch (_) {}
  try { sessionStorage.removeItem(KEY); } catch (_) {}
}

/* ==========================================================
   العرض
   ========================================================== */
const STATUS_LABEL = {
  'جديد':        'تسجيلك قيد المراجعة',
  'تم التواصل':  'تواصلنا معك — في انتظار التأكيد',
  'مؤكد':        'تسجيلك مؤكد ✅',
  'ملغى':        'تسجيلك ملغى'
};

function render(data) {
  const s = data.student || {};

  document.getElementById('who').textContent = s.name || '';

  document.getElementById('hello').innerHTML = `
    <h1>مرحباً ${esc(s.name)} 👋</h1>
    <p>${esc(s.wilaya || '')}${s.wilaya ? ' · ' : ''}${esc(s.phone || '')}</p>
    ${s.status ? `<span class="badge" data-s="${esc(s.status)}">${esc(STATUS_LABEL[s.status] || s.status)}</span>` : ''}
  `;

  const courses = Array.isArray(data.courses) ? data.courses : [];
  document.getElementById('empty').hidden = courses.length > 0;

  document.getElementById('courses').innerHTML = courses.map(c => {
    const mats = Array.isArray(c.materials) ? c.materials : [];
    const meta = [
      c.date  ? `<span>📅 <b>${esc(c.date)}</b></span>`  : '',
      c.time  ? `<span>⏰ <b>${esc(c.time)}</b></span>`  : '',
      c.place ? `<span>📍 <b>${esc(c.place)}</b></span>` : ''
    ].filter(Boolean).join('');

    return `
<article class="course">
  <div class="course__head">
    <div class="course__title">${esc(c.title)}</div>
    ${meta ? `<div class="course__meta">${meta}</div>` : ''}
    ${c.description ? `<p class="course__desc">${esc(c.description)}</p>` : ''}
  </div>
  <div class="course__body">
    <h3>مواد الدورة</h3>
    ${mats.length ? `<div class="mats">${mats.map(matHtml).join('')}</div>`
                  : '<p class="nomats">لم تُضَف مواد لهذه الدورة بعد.</p>'}
  </div>
</article>`;
  }).join('');
}

function matHtml(m) {
  if (m.kind === 'text') {
    return `<div class="mat mat--text">
      <div class="mat__t">📝 ${esc(m.title)}</div>
      <pre>${esc(m.body)}</pre>
    </div>`;
  }
  const safe = /^https?:\/\//i.test(m.url || '') ? m.url : '';
  if (!safe) {
    return `<div class="mat mat--text"><div class="mat__t">📎 ${esc(m.title)}</div></div>`;
  }
  return `<a class="mat" href="${esc(safe)}" target="_blank" rel="noopener">
    <span class="mat__ico">🔗</span>
    <span class="mat__t">${esc(m.title)}</span>
    <span class="mat__arrow">←</span>
  </a>`;
}

/* ==========================================================
   الدخول
   ========================================================== */
async function enter(phone, code, persist, fromSaved) {
  const data = await callPortal(phone, code);
  if (!data || !data.ok) {
    if (fromSaved) clearSession();
    return false;
  }
  saveSession(phone, code, persist);
  document.getElementById('gate').hidden = true;
  document.getElementById('app').hidden = false;
  render(data);
  return true;
}

function initLinks() {
  const msg = encodeURIComponent('السلام عليكم، عندي مشكل في الدخول إلى فضاء الطالب.');
  const href = 'https://wa.me/' + PORTAL.whatsapp + '?text=' + msg;
  const a = document.getElementById('waHelp');
  const b = document.getElementById('waFoot');
  if (a) a.href = href;
  if (b) b.href = 'https://wa.me/' + PORTAL.whatsapp;
}

document.addEventListener('DOMContentLoaded', async () => {
  initLinks();

  const gate = document.getElementById('gateForm');
  const err  = document.getElementById('gateErr');

  // جلسة محفوظة؟ ندخل مباشرة
  const saved = loadSession();
  if (saved && saved.phone && saved.code) {
    try {
      if (await enter(saved.phone, saved.code, true, true)) return;
    } catch (_) { /* نعرض شاشة الدخول */ }
  }

  gate.addEventListener('submit', async e => {
    e.preventDefault();
    const phone = document.getElementById('pPhone').value.trim();
    const code  = document.getElementById('pCode').value.trim();
    const btn   = document.getElementById('gateBtn');
    const keep  = document.getElementById('pRemember').checked;

    err.textContent = '';
    btn.classList.add('is-loading');
    btn.disabled = true;

    try {
      const ok = await enter(phone, code, keep, false);
      if (!ok) err.textContent = 'الرقم أو الرمز غير صحيح. تأكد منهما أو راسلنا على واتساب.';
    } catch (e2) {
      err.textContent = 'تعذّر الاتصال. تحقق من الأنترنت وأعد المحاولة.';
      console.warn(e2);
    }

    btn.classList.remove('is-loading');
    btn.disabled = false;
  });

  document.getElementById('logoutBtn').addEventListener('click', () => {
    clearSession();
    location.reload();
  });
});
