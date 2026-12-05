/* SnapCal app entry: hash router, tab bar, service worker. */

import { onChange, state } from './store.js';
import { $, $$, toast } from './ui.js';
import { renderDashboard } from './views/dashboard.js';
import { renderDiary } from './views/diary.js';
import { renderStats } from './views/stats.js';
import { renderProfile } from './views/profile.js';
import { openScan } from './views/scan.js';

const routes = {
  dashboard: renderDashboard,
  diary: renderDiary,
  stats: renderStats,
  profile: renderProfile
};

let current = 'dashboard';

function routeName() {
  const hash = location.hash.replace(/^#\/?/, '');
  return routes[hash] ? hash : 'dashboard';
}

function render() {
  const root = $('#view');
  const scroll = root.scrollTop;
  routes[current](root);
  root.scrollTop = scroll;

  for (const tab of $$('.tab[data-route]')) {
    tab.classList.toggle('active', tab.dataset.route === current);
  }
}

function navigate() {
  current = routeName();
  render();
}

/* ---------- Wiring ---------- */

window.addEventListener('hashchange', navigate);

for (const tab of $$('.tab[data-route]')) {
  tab.addEventListener('click', () => {
    location.hash = `#/${tab.dataset.route}`;
  });
}

$('#scan-btn').addEventListener('click', () => openScan());

// Re-render the active view whenever state changes (meals, water, goals…).
onChange(() => {
  // The scan modal and sheets manage their own DOM; the tab view refreshes beneath them.
  render();
});

// First run: gentle nudge about the API key.
if (!state.settings.apiKey && !localStorage.getItem('snapcal.onboarded')) {
  localStorage.setItem('snapcal.onboarded', '1');
  setTimeout(() => toast('Tap 📷 to connect Gemini & scan your first meal'), 700);
}

navigate();

/* ---------- Service worker (offline shell + installable) ---------- */

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((err) => {
      console.warn('SnapCal: service worker registration failed', err);
    });
  });
}
