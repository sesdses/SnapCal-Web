/* "Today" screen: calorie ring, macros, water, exercise, insights, recent meals. */

import { state, waterOn, setWater, exerciseOn, setExercise } from '../store.js';
import {
  sumFacts, entriesOn, insights, currentStreak
} from '../stats.js';
import {
  $, esc, fmt, fmtMacros, fmtDate, MEAL_ICONS, MEAL_NAMES,
  toast, openSheet, suggestedMeal
} from '../ui.js';
import { getPhoto } from '../photoStore.js';

export function renderDashboard(root) {
  const goals = state.goals;
  const todayEntries = entriesOn(new Date(), state.entries);
  const eaten = sumFacts(todayEntries);
  const burned = exerciseOn(new Date());
  const water = waterOn(new Date());
  const streak = currentStreak(state.entries);
  const remaining = goals.calories - eaten.calories;

  const lines = insights({
    entries: state.entries,
    goals,
    waterGlasses: water,
    exerciseKcal: burned
  });

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Today</h1>
        <div class="sub">${esc(fmtDate(new Date()))}</div>
      </div>
      ${streak > 0 ? `<span class="streak-badge">🔥 ${streak}</span>` : ''}
    </div>

    <div class="card ring-wrap">
      <div class="ring">
        <svg width="230" height="230" viewBox="0 0 230 230">
          <circle class="track" cx="115" cy="115" r="100" fill="none" stroke-width="14"/>
          <circle class="fill ${remaining < 0 ? 'over' : ''}" cx="115" cy="115" r="100" fill="none"
            stroke-width="14"
            stroke-dasharray="${ringDash(eaten.calories, goals.calories)} 999"
            ${eaten.calories <= 0 ? 'style="stroke:transparent"' : ''}/>
        </svg>
        <div class="ring-center">
          <div class="big">${fmt(Math.abs(remaining))}</div>
          <div class="cap">${remaining < 0 ? 'kcal over' : 'kcal remaining'}</div>
          <div class="row">
            <span><b>${fmt(eaten.calories)}</b> eaten</span>
            <span><b>${fmt(burned)}</b> burned</span>
          </div>
        </div>
      </div>
      <div style="width:100%; margin-top:14px;">
        ${macroBar('Protein', eaten.protein, goals.protein, 'protein')}
        ${macroBar('Carbs', eaten.carbs, goals.carbs, 'carbs')}
        ${macroBar('Fat', eaten.fat, goals.fat, 'fat')}
      </div>
    </div>

    <div class="section-title">Water</div>
    <div class="card">
      <div class="water-row" id="water-row">
        ${Array.from({ length: goals.waterGlasses }, (_, i) => `
          <button class="glass ${i < water ? 'full' : ''}" data-glass="${i + 1}"
            aria-label="${i + 1} glasses"></button>`).join('')}
        <span style="margin-left:auto; font-weight:700; font-size:14px;">${water}/${goals.waterGlasses}</span>
      </div>
    </div>

    <div class="section-title">Exercise</div>
    <div class="card">
      <div class="row" style="padding-top:0;">
        <div class="thumb">🏃</div>
        <div class="main">
          <div class="t">Active burn</div>
          <div class="s">Add a workout manually (Apple Health sync isn't available on the web)</div>
        </div>
        <div class="end"><div class="k">${fmt(burned)}</div><div class="m">kcal</div></div>
      </div>
      <button class="btn ghost small" id="add-exercise" style="width:100%;">+ Add exercise</button>
    </div>

    ${lines.length ? `
      <div class="section-title">Insights</div>
      <div class="card">
        ${lines.map((l) => `<div class="insight"><span class="bulb">💡</span><span>${esc(l)}</span></div>`).join('')}
      </div>` : ''}

    <div class="section-title">Recent meals</div>
    <div class="card">
      ${todayEntries.length
        ? todayEntries.slice(0, 5).map(entryRow).join('')
        : `<div class="empty">
             <div class="icon">📸</div>
             <div class="t">No meals logged yet</div>
             <div class="d">Tap the camera button to scan your first meal.</div>
           </div>`}
    </div>
  `;

  // Water toggling: tap fills up to N glasses, tap the current level to clear.
  $('#water-row', root).addEventListener('click', (e) => {
    const btn = e.target.closest('[data-glass]');
    if (!btn) return;
    const n = Number(btn.dataset.glass);
    setWater(new Date(), water === n ? 0 : n);
  });

  $('#add-exercise', root).addEventListener('click', () => openExerciseSheet());

  for (const row of root.querySelectorAll('[data-entry]')) {
    row.addEventListener('click', () => openEntryDetail(row.dataset.entry));
  }

  hydrateThumbs(root);
}

function ringDash(consumed, goal) {
  const circumference = 2 * Math.PI * 100;
  const pct = Math.min(1, Math.max(0, consumed / Math.max(1, goal)));
  return (circumference * pct).toFixed(1);
}

function macroBar(name, value, goal, cls) {
  const pct = Math.min(100, (value / Math.max(1, goal)) * 100);
  const over = value > goal;
  return `
    <div class="macro">
      <div class="macro-head">
        <span class="name">${name}</span>
        <span class="nums">${fmt(value)} / ${fmt(goal)} g</span>
      </div>
      <div class="macro-track">
        <div class="macro-fill ${cls} ${over ? 'over' : ''}" style="width:${pct}%"></div>
      </div>
    </div>`;
}

function entryRow(e) {
  return `
    <div class="row tap" data-entry="${e.id}">
      <div class="thumb" data-thumb="${e.id}">${MEAL_ICONS[e.mealType] || '🍴'}</div>
      <div class="main">
        <div class="t">${esc(e.title)}</div>
        <div class="s">${MEAL_NAMES[e.mealType] || 'Meal'}${e.items?.length > 1 ? ` · ${e.items.length} items` : ''}</div>
      </div>
      <div class="end">
        <div class="k">${fmt(e.facts?.calories)}</div>
        <div class="m">kcal</div>
      </div>
    </div>`;
}

/** Swap meal emoji for the stored photo when one exists. */
export async function hydrateThumbs(root) {
  for (const el of root.querySelectorAll('[data-thumb]')) {
    const id = el.dataset.thumb;
    try {
      const photo = await getPhoto(id);
      if (photo && el.isConnected) {
        el.innerHTML = `<img src="${photo}" alt="">`;
      }
    } catch { /* thumbnail is optional */ }
  }
}

function openExerciseSheet() {
  openSheet({
    title: 'Add exercise',
    sub: 'Calories burned from a workout or walk.',
    body: `
      <div class="field">
        <label for="ex-kcal">Calories burned</label>
        <input id="ex-kcal" class="input" type="number" inputmode="numeric" min="0" max="5000" placeholder="300">
      </div>
      <div class="btn-row" style="margin-top:16px;">
        <button class="btn ghost" data-act="cancel">Cancel</button>
        <button class="btn" data-act="save">Save</button>
      </div>`,
    onOpen(root, close) {
      root.querySelector('[data-act="cancel"]').onclick = close;
      root.querySelector('[data-act="save"]').onclick = () => {
        const v = Number($('#ex-kcal', root).value);
        if (!v || v < 0) { toast('Enter a calorie amount'); return; }
        setExercise(new Date(), exerciseOn(new Date()) + v);
        close();
        toast(`+${fmt(v)} kcal burned logged`);
      };
      $('#ex-kcal', root).focus();
    }
  });
}

export async function openEntryDetail(id) {
  const entry = state.entries.find((e) => e.id === id);
  if (!entry) return;

  let photoHTML = '';
  try {
    const photo = await getPhoto(entry.id);
    if (photo) photoHTML = `<img class="scan-photo" src="${photo}" alt="${esc(entry.title)}" style="margin-bottom:14px;">`;
  } catch { /* no photo */ }

  const items = entry.items || [];

  openSheet({
    title: entry.title,
    sub: `${MEAL_NAMES[entry.mealType] || 'Meal'} · ${new Date(entry.timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`,
    body: `
      ${photoHTML}
      <div class="totals-bar" style="margin-top:0;">
        <div><div class="k">${fmt(entry.facts?.calories)} kcal</div></div>
        <div class="m">${fmtMacros(entry.facts || {})}</div>
      </div>
      ${items.length > 1 ? `
        <div style="margin-top:14px;">
          ${items.map((it) => `
            <div class="item-card">
              <div class="info">
                <div class="name">${esc(it.name)}</div>
                <div class="portion">${esc(it.portion || '')}</div>
              </div>
              <div class="kcal">${fmt(it.facts?.calories)}</div>
            </div>`).join('')}
        </div>` : ''}
      ${(entry.facts?.fiber || entry.facts?.sugar || entry.facts?.sodium) ? `
        <div style="margin-top:12px;">
          ${entry.facts.fiber ? `<div class="kv"><span class="k">Fiber</span><span class="v">${fmt(entry.facts.fiber)} g</span></div>` : ''}
          ${entry.facts.sugar ? `<div class="kv"><span class="k">Sugar</span><span class="v">${fmt(entry.facts.sugar)} g</span></div>` : ''}
          ${entry.facts.sodium ? `<div class="kv"><span class="k">Sodium</span><span class="v">${fmt(entry.facts.sodium)} mg</span></div>` : ''}
        </div>` : ''}
      <div class="btn-row" style="margin-top:18px;">
        <button class="btn danger" data-act="delete">Delete</button>
        <button class="btn ghost" data-act="close">Done</button>
      </div>`,
    onOpen(root, close) {
      root.querySelector('[data-act="close"]').onclick = close;
      root.querySelector('[data-act="delete"]').onclick = async () => {
        const { deleteEntry } = await import('../store.js');
        const { deletePhoto } = await import('../photoStore.js');
        deleteEntry(entry.id);
        deletePhoto(entry.id).catch(() => {});
        close();
        toast('Meal deleted');
      };
    }
  });
}
