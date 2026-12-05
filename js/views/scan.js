/* The photo → AI → review → save flow, presented as a full-screen modal.
   Mirrors the iOS ScanFlowView. */

import { state, addEntry, setSettings } from '../store.js';
import { analyzeMeal, GeminiError } from '../gemini.js';
import { putPhoto } from '../photoStore.js';
import {
  $, $$, esc, fmt, uid, toast, openModal, suggestedMeal,
  MEAL_NAMES, fileToScaledDataURL
} from '../ui.js';

const Step = { key: 'key', source: 'source', analyzing: 'analyzing', review: 'review', failed: 'failed' };

export function openScan() {
  const flow = {
    step: state.settings.apiKey ? Step.source : Step.key,
    dataURL: null,       // full-size-ish photo for the API + thumbnail
    items: [],
    mealType: suggestedMeal(),
    error: ''
  };

  let modal;

  function draw() {
    const html = render(flow);
    if (modal) {
      // Re-render inside the existing modal to keep the slide-up animation once.
      $('.modal-inner', modal.el).innerHTML = html;
      wire();
    } else {
      modal = openModal(html);
      wire();
    }
  }

  function wire() {
    const el = modal.el;

    // Header close
    $('[data-act="close"]', el)?.addEventListener('click', () => modal.close());

    if (flow.step === Step.key) wireKey(el);
    if (flow.step === Step.source) wireSource(el);
    if (flow.step === Step.analyzing) { runAnalysis(); }
    if (flow.step === Step.review) wireReview(el);
    if (flow.step === Step.failed) wireFailed(el);
  }

  /* ---------- key setup ---------- */

  function wireKey(el) {
    $('[data-act="save-key"]', el).addEventListener('click', () => {
      const key = $('#api-key', el).value.trim();
      if (!key) { toast('Paste your Gemini API key first'); return; }
      setSettings({ apiKey: key });
      flow.step = Step.source;
      draw();
    });
  }

  /* ---------- photo source ---------- */

  function wireSource(el) {
    const cameraInput = $('#camera-input', el);
    const libraryInput = $('#library-input', el);

    $('[data-act="pick"]', el).addEventListener('click', () => cameraInput.click());
    $('[data-act="library"]', el).addEventListener('click', () => libraryInput.click());

    const onPick = async (input) => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        flow.dataURL = await fileToScaledDataURL(file, 1280, 0.82);
        flow.step = Step.analyzing;
        flow.error = '';
        draw();
      } catch (err) {
        toast(err.message || 'Could not read that image');
      }
      input.value = '';
    };

    cameraInput.addEventListener('change', () => onPick(cameraInput));
    libraryInput.addEventListener('change', () => onPick(libraryInput));
  }

  /* ---------- analysis ---------- */

  async function runAnalysis() {
    try {
      const items = await analyzeMeal(flow.dataURL, state.settings.apiKey, state.settings.model);
      flow.items = items;
      flow.step = Step.review;
    } catch (err) {
      flow.error = err instanceof GeminiError ? err.message : 'Something went wrong. Please try again.';
      flow.step = Step.failed;
    }
    draw();
  }

  /* ---------- review ---------- */

  function wireReview(el) {
    $('[data-act="retake"]', el)?.addEventListener('click', () => {
      flow.step = Step.source;
      flow.dataURL = null;
      draw();
    });

    // Meal type segmented control
    for (const btn of $$('[data-meal]', el)) {
      btn.addEventListener('click', () => {
        flow.mealType = btn.dataset.meal;
        for (const b of $$('[data-meal]', el)) b.classList.toggle('active', b === btn);
      });
    }

    // Per-item actions
    for (const btn of $$('[data-edit]', el)) {
      btn.addEventListener('click', () => editItem(Number(btn.dataset.edit)));
    }
    for (const btn of $$('[data-remove]', el)) {
      btn.addEventListener('click', () => {
        flow.items.splice(Number(btn.dataset.remove), 1);
        if (!flow.items.length) { flow.step = Step.source; }
        draw();
      });
    }

    $('[data-act="add-item"]', el)?.addEventListener('click', () => editItem(-1));

    $('[data-act="save"]', el)?.addEventListener('click', saveMeal);
  }

  function editItem(index) {
    const isNew = index < 0;
    const item = isNew
      ? { name: '', portion: '', facts: { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0 }, confidence: 0.9 }
      : flow.items[index];

    const body = `
      <div class="field"><label>Name</label><input id="it-name" class="input" value="${esc(item.name)}" placeholder="e.g. Grilled chicken"></div>
      <div class="field"><label>Portion</label><input id="it-portion" class="input" value="${esc(item.portion)}" placeholder="e.g. 1 cup (150 g)"></div>
      <div class="field-row" style="margin-top:14px;">
        <div class="field"><label>Calories</label><input id="it-cal" class="input" type="number" inputmode="decimal" value="${item.facts.calories || ''}"></div>
        <div class="field"><label>Protein g</label><input id="it-pro" class="input" type="number" inputmode="decimal" value="${item.facts.protein || ''}"></div>
      </div>
      <div class="field-row" style="margin-top:14px;">
        <div class="field"><label>Carbs g</label><input id="it-carb" class="input" type="number" inputmode="decimal" value="${item.facts.carbs || ''}"></div>
        <div class="field"><label>Fat g</label><input id="it-fat" class="input" type="number" inputmode="decimal" value="${item.facts.fat || ''}"></div>
      </div>
      <div class="btn-row" style="margin-top:18px;">
        <button class="btn ghost" data-act="cancel">Cancel</button>
        <button class="btn" data-act="ok">${isNew ? 'Add' : 'Save'}</button>
      </div>`;

    import('../ui.js').then(({ openSheet }) => {
      openSheet({
        title: isNew ? 'Add item' : 'Edit item',
        body,
        onOpen(root, close) {
          root.querySelector('[data-act="cancel"]').onclick = close;
          root.querySelector('[data-act="ok"]').onclick = () => {
            const name = $('#it-name', root).value.trim();
            if (!name) { toast('Give the item a name'); return; }
            const updated = {
              ...item,
              name,
              portion: $('#it-portion', root).value.trim(),
              facts: {
                ...item.facts,
                calories: num($('#it-cal', root).value),
                protein: num($('#it-pro', root).value),
                carbs: num($('#it-carb', root).value),
                fat: num($('#it-fat', root).value)
              }
            };
            if (isNew) flow.items.push(updated);
            else flow.items[index] = updated;
            close();
            draw();
          };
          $('#it-name', root).focus();
        }
      });
    });
  }

  async function saveMeal() {
    if (!flow.items.length) { toast('Add at least one item'); return; }

    const facts = flow.items.reduce((acc, it) => ({
      calories: acc.calories + (it.facts.calories || 0),
      protein: acc.protein + (it.facts.protein || 0),
      carbs: acc.carbs + (it.facts.carbs || 0),
      fat: acc.fat + (it.facts.fat || 0),
      fiber: acc.fiber + (it.facts.fiber || 0),
      sugar: acc.sugar + (it.facts.sugar || 0),
      sodium: acc.sodium + (it.facts.sodium || 0)
    }), { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0 });

    const id = uid();
    const entry = {
      id,
      timestamp: Date.now(),
      mealType: flow.mealType,
      photo: !!flow.dataURL,
      title: flow.items.length === 1
        ? flow.items[0].name
        : `${flow.items[0].name} +${flow.items.length - 1} more`,
      confidence: flow.items.reduce((a, i) => a + i.confidence, 0) / flow.items.length,
      items: flow.items,
      facts
    };

    // Store a small thumbnail in IndexedDB (keep the payload light).
    if (flow.dataURL) {
      try {
        const thumb = await scaleDataURL(flow.dataURL, 480, 0.6);
        await putPhoto(id, thumb);
      } catch { /* thumbnail is optional */ }
    }

    addEntry(entry);
    modal.close();
    toast(`Logged ${fmt(facts.calories)} kcal · ${MEAL_NAMES[entry.mealType]}`);
  }

  /* ---------- failed ---------- */

  function wireFailed(el) {
    $('[data-act="retry"]', el).addEventListener('click', () => {
      flow.step = Step.analyzing;
      flow.error = '';
      draw();
    });
    $('[data-act="manual"]', el).addEventListener('click', async () => {
      modal.close();
      const { openManualAdd } = await import('./diary.js');
      openManualAdd(flow.mealType);
    });
    $('[data-act="settings"]', el).addEventListener('click', async () => {
      modal.close();
      const { openApiSheet } = await import('./profile.js');
      openApiSheet();
    });
  }

  draw();
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** Re-encode a JPEG data URL at a smaller size (for thumbnails). */
function scaleDataURL(dataURL, maxSide, quality) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('thumb failed'));
    img.src = dataURL;
  });
}

/* ---------- rendering ---------- */

function render(flow) {
  const head = (title, showClose = true) => `
    <div class="modal-head">
      <h2>${title}</h2>
      ${showClose ? `<button class="icon-btn" data-act="close" aria-label="Close">✕</button>` : ''}
    </div>`;

  switch (flow.step) {
    case Step.key:
      return `
        ${head('Connect Gemini')}
        <div class="banner info" style="margin-bottom:16px;">
          SnapCal uses Google's free Gemini API to analyze your photos.
          Grab a key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>
          and paste it below. It's stored only in this browser.
        </div>
        <div class="field">
          <label for="api-key">Gemini API key</label>
          <input id="api-key" class="input" type="password" autocomplete="off"
            placeholder="AIza..." value="${esc(state.settings.apiKey)}">
        </div>
        <button class="btn" data-act="save-key" style="margin-top:18px;">Save &amp; continue</button>`;

    case Step.source:
      return `
        ${head('Scan a meal')}
        <div class="card" style="text-align:center; padding:34px 20px;">
          <div style="font-size:46px; margin-bottom:12px;">📷</div>
          <div style="font-weight:800; font-size:18px; margin-bottom:6px;">Point at your food</div>
          <div style="color:var(--text-2); font-size:14px; margin-bottom:20px;">
            Get the whole plate in frame for the best estimate.
          </div>
          <button class="btn" data-act="pick">📸 Take photo</button>
          <div style="height:10px;"></div>
          <button class="btn ghost" data-act="library">🖼️ Choose from library</button>
        </div>
        <input id="camera-input" type="file" accept="image/*" capture="environment" class="sr-only">
        <input id="library-input" type="file" accept="image/*" class="sr-only">`;

    case Step.analyzing:
      return `
        ${head('Analyzing', false)}
        <div class="photo-box">
          <img class="scan-photo" src="${flow.dataURL}" alt="Your meal">
        </div>
        <div class="analyzing">
          <div class="spinner"></div>
          <div class="msg">Gemini is identifying your food…<br>estimating portions and macros</div>
        </div>`;

    case Step.review: {
      const totals = flow.items.reduce((a, i) => ({
        cal: a.cal + i.facts.calories,
        p: a.p + i.facts.protein,
        c: a.c + i.facts.carbs,
        f: a.f + i.facts.fat
      }), { cal: 0, p: 0, c: 0, f: 0 });

      return `
        ${head('Review')}
        <div class="photo-box">
          <img class="scan-photo" src="${flow.dataURL}" alt="Your meal">
          <button class="retake" data-act="retake">Retake</button>
        </div>

        <div class="totals-bar">
          <div><div class="k">${fmt(totals.cal)} kcal</div></div>
          <div class="m">${fmt(totals.p)}P · ${fmt(totals.c)}C · ${fmt(totals.f)}F</div>
        </div>

        <div class="seg" style="margin-top:14px;">
          ${Object.keys(MEAL_NAMES).map((m) => `
            <button data-meal="${m}" class="${flow.mealType === m ? 'active' : ''}">${MEAL_NAMES[m]}</button>`).join('')}
        </div>

        <div style="margin-top:16px;">
          ${flow.items.map((it, i) => itemCard(it, i)).join('')}
        </div>

        <button class="btn outline" data-act="add-item" style="margin-top:12px;">+ Add item</button>
        <button class="btn" data-act="save" style="margin-top:14px;">Save meal</button>`;
    }

    case Step.failed:
      return `
        ${head('Hmm…')}
        <div class="banner error" style="margin-bottom:16px;">${esc(flow.error)}</div>
        <div class="photo-box" style="margin-bottom:16px;">
          <img class="scan-photo" src="${flow.dataURL}" alt="Your meal" style="opacity:0.6;">
        </div>
        <button class="btn" data-act="retry">Try again</button>
        <div style="height:10px;"></div>
        <button class="btn ghost" data-act="manual">Add manually instead</button>
        ${flow.error.includes('API key') || flow.error.includes('401') || flow.error.includes('403')
          ? `<div style="height:10px;"></div><button class="btn outline" data-act="settings">Check API key</button>` : ''}`;

    default:
      return '';
  }
}

function itemCard(it, i) {
  const conf = it.confidence;
  const cls = conf >= 0.75 ? 'hi' : conf >= 0.45 ? 'mid' : 'lo';
  const confLabel = conf >= 0.75 ? 'high' : conf >= 0.45 ? 'medium' : 'low';
  return `
    <div class="item-card">
      <div class="info">
        <div class="name">${esc(it.name)}</div>
        <div class="portion">${esc(it.portion || 'portion not set')}</div>
        <div class="macros">${fmt(it.facts.protein)}P · ${fmt(it.facts.carbs)}C · ${fmt(it.facts.fat)}F</div>
      </div>
      <div>
        <div class="kcal">${fmt(it.facts.calories)}</div>
        <div class="conf"><span class="conf-dot ${cls}"></span>${confLabel}</div>
      </div>
      <div class="acts">
        <button data-edit="${i}" aria-label="Edit">✏️</button>
        <button data-remove="${i}" aria-label="Remove">🗑️</button>
      </div>
    </div>`;
}
