/* Small DOM + formatting helpers shared by all views. */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Escape text for safe interpolation into HTML. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function fmt(n) {
  return Math.round(Number(n) || 0).toLocaleString();
}

export function fmtMacros(f) {
  return `${fmt(f.protein)}P · ${fmt(f.carbs)}C · ${fmt(f.fat)}F`;
}

/** Local YYYY-MM-DD key for a date. */
export function dayKey(d = new Date()) {
  const dt = d instanceof Date ? d : new Date(d);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function dateFromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d, n) {
  const dt = d instanceof Date ? new Date(d) : dateFromKey(d);
  dt.setDate(dt.getDate() + n);
  return dt;
}

export function startOfDay(d = new Date()) {
  const dt = new Date(d);
  dt.setHours(0, 0, 0, 0);
  return dt;
}

export function sameDay(a, b) {
  return dayKey(a) === dayKey(b);
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function fmtDate(d) {
  const dt = new Date(d);
  return `${WEEKDAYS[dt.getDay()]}, ${MONTHS[dt.getMonth()]} ${dt.getDate()}`;
}

export function fmtShortDay(d) {
  const dt = new Date(d);
  return `${MONTHS[dt.getMonth()]} ${dt.getDate()}`;
}

export function fmtTime(d) {
  return new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** Meal emoji icons (SF Symbols equivalents from the iOS app). */
export const MEAL_ICONS = {
  breakfast: '🌅',
  lunch: '☀️',
  dinner: '🌙',
  snack: '🍃'
};

export const MEAL_NAMES = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack'
};

/** Most likely meal for the current hour (ported from MealType.suggested). */
export function suggestedMeal(d = new Date()) {
  const h = new Date(d).getHours();
  if (h >= 4 && h < 11) return 'breakfast';
  if (h >= 11 && h < 15) return 'lunch';
  if (h >= 15 && h < 17) return 'snack';
  if (h >= 17 && h < 23) return 'dinner';
  return 'snack';
}

/** Transient toast notification. */
export function toast(msg) {
  const root = $('#toast-root');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 350);
  }, 2400);
}

/** Bottom sheet. Returns the sheet element; call the returned close() to dismiss. */
export function openSheet({ title, sub = '', body = '', onOpen }) {
  const root = $('#sheet-root');
  root.innerHTML = `
    <div class="backdrop"></div>
    <div class="sheet" role="dialog" aria-modal="true">
      <div class="grabber"></div>
      ${title ? `<h3>${esc(title)}</h3>` : ''}
      ${sub ? `<div class="sheet-sub">${esc(sub)}</div>` : ''}
      <div class="sheet-body">${body}</div>
    </div>`;
  requestAnimationFrame(() => root.classList.add('open'));

  const close = () => {
    root.classList.remove('open');
    setTimeout(() => { root.innerHTML = ''; }, 320);
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  $('.backdrop', root).addEventListener('click', close);

  if (onOpen) onOpen(root, close);
  return { root, close };
}

/** Full-screen modal. Returns { el, close }. */
export function openModal(html, { onOpen } = {}) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal"><div class="modal-inner">${html}</div></div>`;
  document.body.style.overflow = 'hidden';

  const close = () => {
    root.innerHTML = '';
    document.body.style.overflow = '';
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);

  const el = $('.modal', root);
  if (onOpen) onOpen(el, close);
  return { el, close };
}

/** Read a File and downscale it to a JPEG data URL via canvas. */
export function fileToScaledDataURL(file, maxSide = 1280, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that image.')); };
    img.src = url;
  });
}
