/* Diary: browse any day, per-meal totals, tap for detail, manual add. */

import { state, addEntry, deleteEntry } from '../store.js';
import { sumFacts, entriesOn } from '../stats.js';
import {
  $, $$, esc, fmt, fmtMacros, uid, dayKey, addDays, toast,
  openSheet, MEAL_ICONS, MEAL_NAMES, suggestedMeal
} from '../ui.js';
import { deletePhoto } from '../photoStore.js';
import { hydrateThumbs, openEntryDetail } from './dashboard.js';

const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];

let selectedDay = dayKey(new Date());

export function renderDiary(root) {
  const sel = selectedDay;
  const dayEntries = entriesOn(sel, state.entries);
  const total = sumFacts(dayEntries);

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Diary</h1>
        <div class="sub">${dayLabel(sel)}</div>
      </div>
      ${dayEntries.length ? `<span class="chip">${fmt(total.calories)} kcal</span>` : ''}
    </div>

    <div class="date-strip" id="date-strip">${dateStrip(sel)}</div>

    ${MEALS.map((meal) => mealSection(meal, dayEntries)).join('')}

    ${dayEntries.length ? `
      <div class="day-total">
        <div>
          <div class="k">${fmt(total.calories)} kcal</div>
          <div class="m">${fmtMacros(total)} · ${dayEntries.length} item${dayEntries.length > 1 ? 's' : ''}</div>
        </div>
        <div class="m">${fmt(total.fiber)}g fiber</div>
      </div>` : `
      <div class="card" style="margin-top:18px;">
        <div class="empty">
          <div class="icon">🗓️</div>
          <div class="t">Nothing logged this day</div>
          <div class="d">Scan a meal or add one manually.</div>
          <div style="height:14px;"></div>
          <button class="btn small" id="empty-add" style="margin:0 auto;">+ Add meal</button>
        </div>
      </div>`}
  `;

  // Date strip
  $('#date-strip', root).addEventListener('click', (e) => {
    const pill = e.target.closest('[data-day]');
    if (!pill) return;
    selectedDay = pill.dataset.day;
    renderDiary(root);
  });

  // Keep the selected day visible in the strip.
  requestAnimationFrame(() => {
    const strip = $('#date-strip', root);
    const active = $('.day-pill.active', strip);
    if (!strip || !active) return;
    const target = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
    strip.scrollTo({ left: Math.max(0, target), behavior: 'auto' });
  });

  // Meal add buttons
  for (const btn of $$('[data-add-meal]', root)) {
    btn.addEventListener('click', () => openManualAdd(btn.dataset.addMeal, selectedDay));
  }

  // Entry taps
  for (const row of $$('[data-entry]', root)) {
    row.addEventListener('click', () => openEntryDetail(row.dataset.entry));
  }

  // Long-press delete
  for (const row of $$('[data-entry]', root)) {
    let timer = null;
    const start = () => {
      timer = setTimeout(() => confirmDelete(row.dataset.entry), 550);
    };
    const cancel = () => { clearTimeout(timer); };
    row.addEventListener('pointerdown', start);
    row.addEventListener('pointerup', cancel);
    row.addEventListener('pointerleave', cancel);
    row.addEventListener('pointercancel', cancel);
    row.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  $('#empty-add', root)?.addEventListener('click', () => openManualAdd(suggestedMeal(), selectedDay));

  hydrateThumbs(root);
}

function mealSection(meal, dayEntries) {
  const items = dayEntries.filter((e) => e.mealType === meal);
  const kcal = sumFacts(items).calories;

  return `
    <div class="meal-head">
      <div class="mh-l">
        <span>${MEAL_ICONS[meal]}</span>
        <span>${MEAL_NAMES[meal]}</span>
        ${items.length ? `<span class="mh-k">${fmt(kcal)} kcal</span>` : ''}
      </div>
      <button class="add" data-add-meal="${meal}" aria-label="Add to ${MEAL_NAMES[meal]}">+</button>
    </div>
    <div class="card" style="padding-top:4px; padding-bottom:4px;">
      ${items.length
        ? items.map((e) => `
            <div class="row tap" data-entry="${e.id}">
              <div class="thumb" data-thumb="${e.id}">${MEAL_ICONS[e.mealType]}</div>
              <div class="main">
                <div class="t">${esc(e.title)}</div>
                <div class="s">${fmtMacros(e.facts || {})}</div>
              </div>
              <div class="end">
                <div class="k">${fmt(e.facts?.calories)}</div>
                <div class="m">kcal</div>
              </div>
            </div>`).join('')
        : `<div class="row" style="color:var(--text-3); font-size:13.5px; justify-content:center;">— empty —</div>`}
    </div>`;
}

function dateStrip(sel) {
  const today = dayKey(new Date());
  const out = [];
  for (let i = 13; i >= 0; i -= 1) {
    const key = dayKey(addDays(new Date(), -i));
    const d = new Date(`${key}T12:00:00`);
    const hasLogs = state.entries.some((e) => dayKey(e.timestamp) === key);
    out.push(`
      <button class="day-pill ${key === sel ? 'active' : ''} ${key === today ? 'today' : ''}" data-day="${key}">
        <span class="d">${d.toLocaleDateString([], { weekday: 'short' }).slice(0, 2)}</span>
        <span class="n">${d.getDate()}</span>
        <span class="dot ${hasLogs ? '' : 'hidden'}"></span>
      </button>`);
  }
  return out.join('');
}

function dayLabel(key) {
  const today = dayKey(new Date());
  const yesterday = dayKey(addDays(new Date(), -1));
  const d = new Date(`${key}T12:00:00`);
  const pretty = d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  if (key === today) return `Today · ${pretty}`;
  if (key === yesterday) return `Yesterday · ${pretty}`;
  return pretty;
}

function confirmDelete(id) {
  const entry = state.entries.find((e) => e.id === id);
  if (!entry) return;
  openSheet({
    title: 'Delete this meal?',
    sub: entry.title,
    body: `
      <div class="btn-row" style="margin-top:8px;">
        <button class="btn ghost" data-act="cancel">Keep it</button>
        <button class="btn danger" data-act="del">Delete</button>
      </div>`,
    onOpen(root, close) {
      root.querySelector('[data-act="cancel"]').onclick = close;
      root.querySelector('[data-act="del"]').onclick = () => {
        deleteEntry(entry.id);
        deletePhoto(entry.id).catch(() => {});
        close();
        toast('Meal deleted');
      };
    }
  });
}

/* ---------- Manual add ---------- */

export function openManualAdd(mealType = suggestedMeal(), day = dayKey(new Date())) {
  const isToday = day === dayKey(new Date());

  openSheet({
    title: 'Add meal manually',
    sub: isToday ? undefined : `For ${new Date(`${day}T12:00:00`).toLocaleDateString([], { month: 'long', day: 'numeric' })}`,
    body: `
      <div class="field"><label>Meal</label>
        <div class="seg" id="ma-meal">
          ${MEALS.map((m) => `<button data-m="${m}" class="${m === mealType ? 'active' : ''}">${MEAL_NAMES[m]}</button>`).join('')}
        </div>
      </div>
      <div class="field"><label>Name</label>
        <input id="ma-name" class="input" placeholder="e.g. Turkey sandwich" autocomplete="off"></div>
      <div class="field"><label>Portion (optional)</label>
        <input id="ma-portion" class="input" placeholder="e.g. 1 plate (300 g)" autocomplete="off"></div>
      <div class="field-row" style="margin-top:14px;">
        <div class="field"><label>Calories</label>
          <input id="ma-cal" class="input" type="number" inputmode="decimal" placeholder="450"></div>
        <div class="field"><label>Protein g</label>
          <input id="ma-pro" class="input" type="number" inputmode="decimal" placeholder="30"></div>
      </div>
      <div class="field-row" style="margin-top:14px;">
        <div class="field"><label>Carbs g</label>
          <input id="ma-carb" class="input" type="number" inputmode="decimal" placeholder="45"></div>
        <div class="field"><label>Fat g</label>
          <input id="ma-fat" class="input" type="number" inputmode="decimal" placeholder="15"></div>
      </div>
      <button class="btn" data-act="save" style="margin-top:18px;">Add to diary</button>`,
    onOpen(root, close) {
      let meal = mealType;
      for (const btn of root.querySelectorAll('[data-m]')) {
        btn.addEventListener('click', () => {
          meal = btn.dataset.m;
          for (const b of root.querySelectorAll('[data-m]')) b.classList.toggle('active', b === btn);
        });
      }

      root.querySelector('[data-act="save"]').onclick = () => {
        const name = $('#ma-name', root).value.trim();
        if (!name) { toast('Give the meal a name'); return; }

        const calories = Number($('#ma-cal', root).value) || 0;
        const protein = Number($('#ma-pro', root).value) || 0;
        const carbs = Number($('#ma-carb', root).value) || 0;
        const fat = Number($('#ma-fat', root).value) || 0;
        const portion = $('#ma-portion', root).value.trim();

        if (!calories && !protein && !carbs && !fat) {
          toast('Enter at least calories or macros');
          return;
        }

        const ts = isToday
          ? Date.now()
          : new Date(`${day}T12:00:00`).getTime() + (Date.now() % 3600000);

        addEntry({
          id: uid(),
          timestamp: ts,
          mealType: meal,
          title: name,
          confidence: 1,
          items: [{
            id: uid(), name, portion,
            facts: { calories, protein, carbs, fat, fiber: 0, sugar: 0, sodium: 0 },
            confidence: 1
          }],
          facts: { calories, protein, carbs, fat, fiber: 0, sugar: 0, sodium: 0 }
        });

        close();
        toast(`Added ${fmt(calories)} kcal`);
      };

      $('#ma-name', root).focus();
    }
  });
}
