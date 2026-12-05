/* Stats: streaks, 7-day calorie chart, macro averages, weight trend, achievements. */

import { state, logWeight } from '../store.js';
import {
  summary, dailyCalories, averageCalories, sumFacts, entriesOn, ACHIEVEMENTS
} from '../stats.js';
import {
  $, esc, fmt, fmtMacros, toast, openSheet, dayKey, addDays, fmtShortDay
} from '../ui.js';

export function renderStats(root) {
  const s = summary(state.entries, state.water, state.goals);
  const avg = averageCalories(state.entries, 7);
  const last7 = dailyCalories(state.entries, 7);

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Stats</h1>
        <div class="sub">Your progress at a glance</div>
      </div>
    </div>

    <div class="stat-grid">
      ${tile(`${s.streak}`, 'Day streak 🔥')}
      ${tile(`${s.bestStreak}`, 'Best streak')}
      ${tile(`${s.daysLogged}`, 'Days logged')}
      ${tile(`${s.goalHitDays}`, 'Goal hits 🎯')}
      ${tile(`${s.totalEntries}`, 'Meals logged')}
      ${tile(`${s.photoEntries}`, 'Photos scanned 📷')}
    </div>

    <div class="section-title">Last 7 days</div>
    <div class="card">
      <div style="display:flex; justify-content:space-between; margin-bottom:12px;">
        <span style="font-size:13.5px; color:var(--text-2);">Daily average</span>
        <span style="font-weight:800;">${fmt(avg)} / ${fmt(state.goals.calories)} kcal</span>
      </div>
      ${calorieChart(last7, state.goals.calories)}
    </div>

    <div class="section-title">Weight trend</div>
    <div class="card">
      ${weightSection()}
    </div>

    <div class="section-title">Achievements</div>
    <div class="ach-grid">
      ${ACHIEVEMENTS.map((a) => {
        const unlocked = a.test(s);
        return `
          <div class="ach ${unlocked ? 'unlocked' : 'locked'}">
            <div class="medal">${a.icon}</div>
            <div>
              <div class="t">${esc(a.title)}</div>
              <div class="d">${esc(a.detail)}</div>
            </div>
          </div>`;
      }).join('')}
    </div>

    <div class="about-note">
      Goal hits count days where intake landed between 70% and 105% of your calorie target.
      Streaks count consecutive days with at least one logged meal.
    </div>
  `;

  $('#log-weight', root)?.addEventListener('click', openWeightSheet);
}

function tile(value, label) {
  return `<div class="stat-tile"><div class="value">${value}</div><div class="label">${label}</div></div>`;
}

/* ---------- Calorie bar chart (pure SVG) ---------- */

function calorieChart(series, goal) {
  const W = 320;
  const H = 150;
  const pad = { top: 16, bottom: 22, left: 4, right: 4 };
  const chartH = H - pad.top - pad.bottom;
  const max = Math.max(goal * 1.15, ...series.map((d) => d.calories));
  const barW = (W - pad.left - pad.right) / series.length;
  const gap = barW * 0.28;

  const goalY = pad.top + chartH * (1 - goal / max);

  const bars = series.map((d, i) => {
    const h = chartH * (d.calories / max);
    const x = pad.left + i * barW + gap / 2;
    const y = pad.top + chartH - h;
    const over = d.calories > goal;
    const label = d.date.toLocaleDateString([], { weekday: 'narrow' });
    return `
      <rect class="bar ${over ? 'over' : ''}" x="${x.toFixed(1)}" y="${y.toFixed(1)}"
        width="${(barW - gap).toFixed(1)}" height="${Math.max(h, d.calories > 0 ? 3 : 0).toFixed(1)}" rx="4"/>
      ${d.calories > 0 ? `<text class="val-label" x="${(x + (barW - gap) / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle">${Math.round(d.calories)}</text>` : ''}
      <text class="axis-label" x="${(x + (barW - gap) / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${label}</text>`;
  }).join('');

  return `
    <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Calories over the last 7 days">
      <line class="goal-line" x1="${pad.left}" y1="${goalY.toFixed(1)}" x2="${W - pad.right}" y2="${goalY.toFixed(1)}"/>
      <text class="axis-label" x="${W - pad.right}" y="${(goalY - 5).toFixed(1)}" text-anchor="end">goal ${fmt(goal)}</text>
      ${bars}
    </svg>`;
}

/* ---------- Weight ---------- */

function weightSection() {
  const w = state.weight;
  const unit = state.settings.units === 'imperial' ? 'lb' : 'kg';
  const toDisplay = (kg) => (unit === 'lb' ? kg * 2.20462 : kg);

  if (!w.length) {
    return `
      <div class="empty" style="padding:22px 10px;">
        <div class="icon">⚖️</div>
        <div class="t">No weight logged</div>
        <div class="d">Track your trend over time.</div>
        <div style="height:14px;"></div>
        <button class="btn small" id="log-weight" style="margin:0 auto;">Log weight</button>
      </div>`;
  }

  const latest = w[w.length - 1];
  const first = w[0];
  const delta = toDisplay(latest.kg) - toDisplay(first.kg);
  const trend = Math.abs(delta) < 0.1 ? 'holding steady' : delta < 0 ? `down ${Math.abs(delta).toFixed(1)} ${unit}` : `up ${delta.toFixed(1)} ${unit}`;

  return `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
      <div>
        <span style="font-size:24px; font-weight:800;">${toDisplay(latest.kg).toFixed(1)} ${unit}</span>
        <span style="font-size:13px; color:var(--text-2); margin-left:6px;">${trend}</span>
      </div>
      <button class="btn small ghost" id="log-weight">+ Log</button>
    </div>
    ${weightChart(w)}`;
}

function weightChart(entries) {
  if (entries.length < 2) {
    return `<div style="font-size:13px; color:var(--text-2); text-align:center; padding:8px;">Log again tomorrow to see your trend line.</div>`;
  }

  const W = 320;
  const H = 130;
  const pad = { top: 14, bottom: 20, left: 8, right: 8 };
  const chartW = W - pad.left - pad.right;
  const chartH = H - pad.top - pad.bottom;

  const kgs = entries.map((e) => e.kg);
  let min = Math.min(...kgs);
  let max = Math.max(...kgs);
  if (max - min < 1) { min -= 0.5; max += 0.5; }
  const span = max - min;

  const pts = entries.map((e, i) => {
    const x = pad.left + (i / (entries.length - 1)) * chartW;
    const y = pad.top + chartH * (1 - (e.kg - min) / span);
    return [x, y];
  });

  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)} ${pad.top + chartH} L${pts[0][0].toFixed(1)} ${pad.top + chartH} Z`;
  const dots = pts.map(([x, y]) => `<circle class="pt" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"/>`).join('');

  return `
    <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight trend">
      <defs>
        <linearGradient id="weight-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#3da3ff" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="#3da3ff" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <path class="area" d="${area}"/>
      <path class="line" d="${line}"/>
      ${dots}
      <text class="axis-label" x="${pad.left}" y="${H - 5}">${fmtShortDay(new Date(`${entries[0].day}T12:00:00`))}</text>
      <text class="axis-label" x="${W - pad.right}" y="${H - 5}" text-anchor="end">${fmtShortDay(new Date(`${entries[entries.length - 1].day}T12:00:00`))}</text>
      <text class="axis-label" x="${pad.left}" y="${pad.top - 4}">${max.toFixed(1)}</text>
    </svg>`;
}

function openWeightSheet() {
  const unit = state.settings.units === 'imperial' ? 'lb' : 'kg';
  openSheet({
    title: 'Log weight',
    body: `
      <div class="field">
        <label>Weight (${unit})</label>
        <input id="w-input" class="input" type="number" inputmode="decimal" step="0.1"
          placeholder="${unit === 'lb' ? '150' : '68'}">
      </div>
      <button class="btn" data-act="save" style="margin-top:16px;">Save</button>`,
    onOpen(root, close) {
      root.querySelector('[data-act="save"]').onclick = () => {
        const v = Number($('#w-input', root).value);
        if (!v || v <= 0) { toast('Enter your weight'); return; }
        logWeight(unit === 'lb' ? v / 2.20462 : v);
        close();
        toast('Weight logged');
        // Re-render stats
        const view = $('#view');
        import('./stats.js').then((m) => m.renderStats(view));
      };
      $('#w-input', root).focus();
    }
  });
}
