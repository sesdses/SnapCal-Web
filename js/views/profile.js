/* Profile & settings: Gemini key, body profile → goals, units, data export. */

import { state, setSettings, setProfile, setGoals, calculateGoals, exportData, importData, clearAll } from '../store.js';
import { $, esc, toast, openSheet } from '../ui.js';

const ACTIVITIES = [
  ['sedentary', 'Sedentary (little exercise)'],
  ['light', 'Lightly active (1–3 days/wk)'],
  ['moderate', 'Moderately active (3–5 days/wk)'],
  ['active', 'Active (6–7 days/wk)'],
  ['veryActive', 'Very active (hard exercise)']
];

const GOALS = [
  ['lose', 'Lose weight'],
  ['maintain', 'Maintain'],
  ['gain', 'Gain weight']
];

const SEXES = [
  ['female', 'Female'],
  ['male', 'Male'],
  ['unspecified', 'Prefer not to say']
];

export function renderProfile(root) {
  const p = state.profile;
  const s = state.settings;
  const g = state.goals;
  const hasKey = !!s.apiKey;

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Profile</h1>
        <div class="sub">Goals, AI connection &amp; data</div>
      </div>
    </div>

    <div class="section-title">Gemini AI</div>
    <div class="card">
      <div class="switch-row" style="padding-top:4px;">
        <div class="info">
          <div class="t">${hasKey ? '✓ API key connected' : 'No API key yet'}</div>
          <div class="d">Model: ${esc(s.model)}</div>
        </div>
        <button class="btn small ${hasKey ? 'ghost' : ''}" id="edit-key">${hasKey ? 'Change' : 'Add key'}</button>
      </div>
      <div class="divider"></div>
      <div class="field">
        <label>Model</label>
        <select id="model-select">
          ${['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash']
            .map((m) => `<option value="${m}" ${m === s.model ? 'selected' : ''}>${m}</option>`).join('')}
        </select>
        <div class="hint">Free-tier keys work with all of these. Quota varies by model.</div>
      </div>
    </div>

    <div class="section-title">Body profile</div>
    <div class="card">
      <div class="field">
        <label>Biological sex (for BMR)</label>
        <select id="p-sex">
          ${SEXES.map(([v, t]) => `<option value="${v}" ${v === p.sex ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
      </div>
      <div class="field-row" style="margin-top:14px;">
        <div class="field"><label>Age</label>
          <input id="p-age" class="input" type="number" inputmode="numeric" value="${p.age}"></div>
        <div class="field"><label>Height (cm)</label>
          <input id="p-height" class="input" type="number" inputmode="decimal" value="${p.heightCm}"></div>
      </div>
      <div class="field-row" style="margin-top:14px;">
        <div class="field"><label>Weight (kg)</label>
          <input id="p-weight" class="input" type="number" inputmode="decimal" step="0.1" value="${p.weightKg}"></div>
        <div class="field"><label>Activity</label>
          <select id="p-activity">
            ${ACTIVITIES.map(([v, t]) => `<option value="${v}" ${v === p.activity ? 'selected' : ''}>${t}</option>`).join('')}
          </select></div>
      </div>
      <div class="field" style="margin-top:14px;">
        <label>Goal</label>
        <select id="p-goal">
          ${GOALS.map(([v, t]) => `<option value="${v}" ${v === p.goal ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
      </div>
      <button class="btn" id="apply-goals" style="margin-top:16px;">Calculate targets from profile</button>
    </div>

    <div class="section-title">Daily targets</div>
    <div class="card">
      <div class="field-row">
        <div class="field"><label>Calories</label>
          <input id="g-cal" class="input" type="number" inputmode="numeric" value="${g.calories}"></div>
        <div class="field"><label>Water (glasses)</label>
          <input id="g-water" class="input" type="number" inputmode="numeric" value="${g.waterGlasses}"></div>
      </div>
      <div class="field-row" style="margin-top:14px;">
        <div class="field"><label>Protein (g)</label>
          <input id="g-pro" class="input" type="number" inputmode="numeric" value="${g.protein}"></div>
        <div class="field"><label>Carbs (g)</label>
          <input id="g-carb" class="input" type="number" inputmode="numeric" value="${g.carbs}"></div>
      </div>
      <div class="field" style="margin-top:14px;"><label>Fat (g)</label>
        <input id="g-fat" class="input" type="number" inputmode="numeric" value="${g.fat}"></div>
      <button class="btn ghost" id="save-goals" style="margin-top:16px;">Save targets</button>
    </div>

    <div class="section-title">Preferences</div>
    <div class="card">
      <div class="switch-row">
        <div class="info">
          <div class="t">Units</div>
          <div class="d">Weight display in stats &amp; logging</div>
        </div>
        <div class="seg" style="width:170px;" id="units-seg">
          <button data-u="metric" class="${s.units === 'metric' ? 'active' : ''}">kg</button>
          <button data-u="imperial" class="${s.units === 'imperial' ? 'active' : ''}">lb</button>
        </div>
      </div>
    </div>

    <div class="section-title">Your data</div>
    <div class="card">
      <div class="btn-row">
        <button class="btn ghost" id="export-btn">Export</button>
        <button class="btn ghost" id="import-btn">Import</button>
      </div>
      <div style="height:10px;"></div>
      <button class="btn danger" id="clear-btn">Delete all data</button>
      <input id="import-file" type="file" accept="application/json" class="sr-only">
    </div>

    <div class="about-note">
      <b>About SnapCal (web).</b> Photos are sent directly to Google's Gemini API for analysis —
      there is no SnapCal server. Your API key and diary are stored only in this browser's storage
      (clearing browser data deletes them; use Export to back up).
      Portion estimates are AI guesses, not medical advice.
      No Apple Health sync on the web — add exercise manually from the dashboard.
    </div>
  `;

  $('#edit-key', root).addEventListener('click', openApiSheet);
  $('#model-select', root).addEventListener('change', (e) => {
    setSettings({ model: e.target.value });
    toast(`Model set to ${e.target.value}`);
  });

  $('#apply-goals', root).addEventListener('click', () => {
    const profile = readProfile(root);
    setProfile(profile);
    const goals = calculateGoals(profile);
    setGoals(goals);
    toast('Targets calculated from your profile');
    import('./profile.js').then((m) => m.renderProfile($('#view')));
  });

  $('#save-goals', root).addEventListener('click', () => {
    setGoals({
      calories: Number($('#g-cal', root).value) || state.goals.calories,
      protein: Number($('#g-pro', root).value) || state.goals.protein,
      carbs: Number($('#g-carb', root).value) || state.goals.carbs,
      fat: Number($('#g-fat', root).value) || state.goals.fat,
      waterGlasses: Number($('#g-water', root).value) || state.goals.waterGlasses
    });
    toast('Targets saved');
  });

  for (const btn of root.querySelectorAll('[data-u]')) {
    btn.addEventListener('click', () => {
      setSettings({ units: btn.dataset.u });
      for (const b of root.querySelectorAll('[data-u]')) b.classList.toggle('active', b === btn);
    });
  }

  $('#export-btn', root).addEventListener('click', () => {
    const blob = new Blob([exportData()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `snapcal-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Backup downloaded');
  });

  $('#import-btn', root).addEventListener('click', () => $('#import-file', root).click());
  $('#import-file', root).addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      importData(await file.text());
      toast('Backup restored');
      import('./profile.js').then((m) => m.renderProfile($('#view')));
    } catch (err) {
      toast(err.message || 'Import failed');
    }
    e.target.value = '';
  });

  $('#clear-btn', root).addEventListener('click', () => {
    openSheet({
      title: 'Delete all data?',
      sub: 'This erases every meal, stat and setting from this browser. It cannot be undone.',
      body: `
        <div class="btn-row" style="margin-top:8px;">
          <button class="btn ghost" data-act="cancel">Cancel</button>
          <button class="btn danger" data-act="wipe">Delete everything</button>
        </div>`,
      onOpen(sheet, close) {
        sheet.querySelector('[data-act="cancel"]').onclick = close;
        sheet.querySelector('[data-act="wipe"]').onclick = async () => {
          clearAll();
          const { clearPhotos } = await import('../photoStore.js');
          clearPhotos().catch(() => {});
          close();
          toast('All data deleted');
          import('./profile.js').then((m) => m.renderProfile($('#view')));
        };
      }
    });
  });
}

function readProfile(root) {
  return {
    sex: $('#p-sex', root).value,
    age: Number($('#p-age', root).value) || state.profile.age,
    heightCm: Number($('#p-height', root).value) || state.profile.heightCm,
    weightKg: Number($('#p-weight', root).value) || state.profile.weightKg,
    activity: $('#p-activity', root).value,
    goal: $('#p-goal', root).value
  };
}

/** API key sheet — shared with the scan flow's failed step. */
export function openApiSheet() {
  openSheet({
    title: 'Gemini API key',
    sub: 'Free from Google AI Studio. Stored only in this browser.',
    body: `
      <div class="field">
        <input id="key-input" class="input" type="password" autocomplete="off"
          placeholder="AIza..." value="${esc(state.settings.apiKey)}">
        <div class="hint">Get one at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a></div>
      </div>
      <div class="btn-row" style="margin-top:16px;">
        ${state.settings.apiKey ? `<button class="btn danger" data-act="clear">Remove</button>` : ''}
        <button class="btn" data-act="save">Save</button>
      </div>`,
    onOpen(root, close) {
      root.querySelector('[data-act="save"]').onclick = () => {
        const key = $('#key-input', root).value.trim();
        setSettings({ apiKey: key });
        close();
        toast(key ? 'API key saved' : 'API key removed');
        import('./profile.js').then((m) => m.renderProfile($('#view')));
      };
      root.querySelector('[data-act="clear"]')?.addEventListener('click', () => {
        setSettings({ apiKey: '' });
        close();
        toast('API key removed');
        import('./profile.js').then((m) => m.renderProfile($('#view')));
      });
      $('#key-input', root).focus();
    }
  });
}
