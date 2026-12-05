/* App state + persistence (localStorage). Data model mirrors the iOS SwiftData models. */

const KEYS = {
  entries: 'snapcal.entries',
  water: 'snapcal.water',
  weight: 'snapcal.weight',
  exercise: 'snapcal.exercise',
  goals: 'snapcal.goals',
  profile: 'snapcal.profile',
  settings: 'snapcal.settings'
};

export const DEFAULT_GOALS = { calories: 2000, protein: 140, carbs: 200, fat: 65, waterGlasses: 8 };

export const DEFAULT_PROFILE = {
  sex: 'female',
  age: 28,
  heightCm: 170,
  weightKg: 68,
  activity: 'moderate',
  goal: 'lose'
};

export const DEFAULT_SETTINGS = {
  apiKey: '',
  model: 'gemini-3.8-flash',
  units: 'metric' // metric (kg/cm) | imperial (lb/in)
};

export const MODEL_CHOICES = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash'
];

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

function loadArray(key) {
  try {
    const raw = localStorage.getItem(key);
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('SnapCal: storage save failed', err);
  }
}

/* ---------- State ---------- */

export const state = {
  entries: loadArray(KEYS.entries),
  water: load(KEYS.water, {}),          // { 'YYYY-MM-DD': glasses }
  weight: loadArray(KEYS.weight),        // [{ day: 'YYYY-MM-DD', kg }]
  exercise: load(KEYS.exercise, {}),     // { 'YYYY-MM-DD': kcal }
  goals: load(KEYS.goals, DEFAULT_GOALS),
  profile: load(KEYS.profile, DEFAULT_PROFILE),
  settings: load(KEYS.settings, DEFAULT_SETTINGS)
};

const listeners = new Set();

/** Subscribe to state changes. Returns an unsubscribe function. */
export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) fn(state);
}

function persist() {
  save(KEYS.entries, state.entries);
  save(KEYS.water, state.water);
  save(KEYS.weight, state.weight);
  save(KEYS.exercise, state.exercise);
  save(KEYS.goals, state.goals);
  save(KEYS.profile, state.profile);
  save(KEYS.settings, state.settings);
}

function commit() {
  persist();
  emit();
}

/* ---------- Entries (meals) ---------- */

export function addEntry(entry) {
  state.entries.push(entry);
  commit();
}

export function updateEntry(id, patch) {
  const i = state.entries.findIndex((e) => e.id === id);
  if (i >= 0) {
    state.entries[i] = { ...state.entries[i], ...patch };
    commit();
  }
}

export function deleteEntry(id) {
  state.entries = state.entries.filter((e) => e.id !== id);
  commit();
}

/* ---------- Water ---------- */

export function setWater(day, glasses) {
  const key = typeof day === 'string' ? day : dayKeyOf(day);
  if (glasses <= 0) delete state.water[key];
  else state.water[key] = glasses;
  commit();
}

export function waterOn(day) {
  return state.water[typeof day === 'string' ? day : dayKeyOf(day)] || 0;
}

/* ---------- Weight ---------- */

export function logWeight(kg) {
  const key = dayKeyOf(new Date());
  const existing = state.weight.findIndex((w) => w.day === key);
  const rec = { day: key, kg: Math.round(kg * 10) / 10 };
  if (existing >= 0) state.weight[existing] = rec;
  else state.weight.push(rec);
  state.weight.sort((a, b) => a.day.localeCompare(b.day));
  commit();
}

/* ---------- Exercise (manual, replaces Apple Watch burn) ---------- */

export function setExercise(day, kcal) {
  const key = typeof day === 'string' ? day : dayKeyOf(day);
  if (!kcal) delete state.exercise[key];
  else state.exercise[key] = Math.round(kcal);
  commit();
}

export function exerciseOn(day) {
  return state.exercise[typeof day === 'string' ? day : dayKeyOf(day)] || 0;
}

/* ---------- Goals / profile / settings ---------- */

export function setGoals(goals) {
  state.goals = { ...DEFAULT_GOALS, ...goals };
  commit();
}

export function setProfile(profile) {
  state.profile = { ...state.profile, ...profile };
  commit();
}

export function setSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  commit();
}

/** Mifflin-St Jeor + activity + goal → macro targets (ported from UserProfile). */
export function calculateGoals(profile) {
  const p = { ...DEFAULT_PROFILE, ...profile };
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age;
  const bmr = p.sex === 'male' ? base + 5 : p.sex === 'female' ? base - 161 : base - 78;
  const multipliers = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, veryActive: 1.9 };
  const tdee = bmr * (multipliers[p.activity] || 1.55);
  const calories = p.goal === 'lose' ? Math.max(1200, tdee - 400) : p.goal === 'gain' ? tdee + 300 : tdee;

  const proteinPerKg = p.goal === 'lose' ? 1.8 : 1.6;
  const protein = Math.round(p.weightKg * proteinPerKg);
  const fat = Math.round(p.weightKg * 0.8);
  const carbs = Math.max(50, Math.round((calories - protein * 4 - fat * 9) / 4));

  return {
    calories: Math.round(calories),
    protein,
    carbs,
    fat,
    waterGlasses: state.goals.waterGlasses
  };
}

/* ---------- Data management ---------- */

export function exportData() {
  return JSON.stringify({
    app: 'SnapCal',
    version: 1,
    exportedAt: new Date().toISOString(),
    entries: state.entries,
    water: state.water,
    weight: state.weight,
    exercise: state.exercise,
    goals: state.goals,
    profile: state.profile,
    settings: { ...state.settings, apiKey: undefined }
  }, null, 2);
}

export function importData(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (!data || data.app !== 'SnapCal') throw new Error('Not a SnapCal backup file.');
  if (Array.isArray(data.entries)) state.entries = data.entries;
  if (data.water && typeof data.water === 'object') state.water = data.water;
  if (Array.isArray(data.weight)) state.weight = data.weight;
  if (data.exercise && typeof data.exercise === 'object') state.exercise = data.exercise;
  if (data.goals) state.goals = { ...DEFAULT_GOALS, ...data.goals };
  if (data.profile) state.profile = { ...DEFAULT_PROFILE, ...data.profile };
  commit();
}

export function clearAll() {
  Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  state.entries = [];
  state.water = {};
  state.weight = [];
  state.exercise = {};
  state.goals = { ...DEFAULT_GOALS };
  state.profile = { ...DEFAULT_PROFILE };
  state.settings = { ...DEFAULT_SETTINGS };
  commit();
}

function dayKeyOf(d) {
  const dt = new Date(d);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}
