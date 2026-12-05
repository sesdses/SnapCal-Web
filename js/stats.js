/* Pure aggregation functions — a direct port of the iOS StatsCalculator. */

import { dayKey, addDays, startOfDay } from './ui.js';

/* ---------- Totals ---------- */

export function sumFacts(entries) {
  return entries.reduce((acc, e) => {
    const f = e.facts || {};
    return {
      calories: acc.calories + (f.calories || 0),
      protein: acc.protein + (f.protein || 0),
      carbs: acc.carbs + (f.carbs || 0),
      fat: acc.fat + (f.fat || 0),
      fiber: acc.fiber + (f.fiber || 0),
      sugar: acc.sugar + (f.sugar || 0),
      sodium: acc.sodium + (f.sodium || 0)
    };
  }, { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0 });
}

export function entriesOn(day, entries) {
  const key = dayKey(day);
  return entries
    .filter((e) => dayKey(e.timestamp) === key)
    .sort((a, b) => b.timestamp - a.timestamp);
}

/* ---------- Streaks & goals ---------- */

function loggedDays(entries) {
  return new Set(entries.map((e) => dayKey(e.timestamp)));
}

/** Consecutive days with ≥1 log, ending today (or yesterday if today isn't logged yet). */
export function currentStreak(entries) {
  const days = loggedDays(entries);
  if (!days.size) return 0;

  let key = dayKey(new Date());
  if (!days.has(key)) {
    key = dayKey(addDays(new Date(), -1));
    if (!days.has(key)) return 0;
  }

  let streak = 0;
  while (days.has(key)) {
    streak += 1;
    key = dayKey(addDays(key, -1));
  }
  return streak;
}

export function bestStreak(entries) {
  const days = [...loggedDays(entries)].sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const key of days) {
    if (prev && dayKey(addDays(prev, 1)) === key) run += 1;
    else run = 1;
    best = Math.max(best, run);
    prev = key;
  }
  return best;
}

/** Days where intake landed in the healthy band (70%–105% of the calorie target). */
export function goalHitDays(entries, goals) {
  const byDay = new Map();
  for (const e of entries) {
    const key = dayKey(e.timestamp);
    byDay.set(key, (byDay.get(key) || 0) + (e.facts?.calories || 0));
  }
  let hits = 0;
  for (const total of byDay.values()) {
    if (total >= goals.calories * 0.7 && total <= goals.calories * 1.05) hits += 1;
  }
  return hits;
}

export function summary(entries, water, goals) {
  const waterTotal = Object.values(water).reduce((a, b) => a + b, 0);
  return {
    totalEntries: entries.length,
    photoEntries: entries.filter((e) => e.photo).length,
    daysLogged: loggedDays(entries).size,
    streak: currentStreak(entries),
    bestStreak: bestStreak(entries),
    goalHitDays: goalHitDays(entries, goals),
    totalWaterGlasses: waterTotal
  };
}

/* ---------- Series ---------- */

/** Calories per day for the last `days` days, oldest first. */
export function dailyCalories(entries, days = 7, end = new Date()) {
  const today = startOfDay(end);
  const out = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = addDays(today, -offset);
    const total = sumFacts(entriesOn(day, entries)).calories;
    out.push({ date: day, calories: total });
  }
  return out;
}

export function averageCalories(entries, days = 7) {
  const series = dailyCalories(entries, days);
  const logged = series.filter((s) => s.calories > 0);
  if (!logged.length) return 0;
  return logged.reduce((a, s) => a + s.calories, 0) / logged.length;
}

/* ---------- Insights ---------- */

/** Short, motivating lines for the dashboard. Up to three, priority order. */
export function insights({ entries, goals, waterGlasses, exerciseKcal }) {
  const consumed = sumFacts(entriesOn(new Date(), entries));
  const remaining = goals.calories - consumed.calories;
  const streak = currentStreak(entries);
  const lines = [];

  if (remaining < -20) {
    const minutes = Math.round(-remaining / 4); // ~4 kcal burned per minute of walking
    lines.push(`You're ${Math.round(-remaining)} kcal over budget — about ${minutes} min of walking would burn it off.`);
  } else if (remaining <= 300) {
    lines.push(`Only ${Math.max(0, Math.round(remaining))} kcal left today — you've got this.`);
  } else {
    lines.push(`${Math.round(remaining)} kcal left today. Plenty of room for a great meal.`);
  }

  const proteinRemaining = goals.protein - consumed.protein;
  if (proteinRemaining >= 25) {
    lines.push(`Protein at ${Math.round(consumed.protein)}/${Math.round(goals.protein)} g — roughly ${Math.round(proteinRemaining / 4)} g still to go.`);
  }

  const hour = new Date().getHours();
  if (waterGlasses < Math.max(1, goals.waterGlasses / 2) && hour >= 16) {
    lines.push(`Hydration check: ${waterGlasses} of ${goals.waterGlasses} glasses today.`);
  }

  if (streak >= 2) {
    lines.push(`🔥 ${streak}-day streak — log today to keep it alive.`);
  }

  if (exerciseKcal >= 400) {
    lines.push(`You burned ${Math.round(exerciseKcal)} kcal exercising — earned dessert.`);
  }

  return lines.slice(0, 3);
}

/* ---------- Achievements ---------- */

export const ACHIEVEMENTS = [
  { id: 'first_bite', title: 'First Bite', detail: 'Log your first meal', icon: '🍽️', test: (s) => s.totalEntries >= 1 },
  { id: 'photo_pro', title: 'Photo Pro', detail: 'Scan 10 meals with the camera', icon: '📷', test: (s) => s.photoEntries >= 10 },
  { id: 'week_warrior', title: 'Week Warrior', detail: 'Keep a 7-day logging streak', icon: '🔥', test: (s) => s.streak >= 7 || s.bestStreak >= 7 },
  { id: 'iron_will', title: 'Iron Will', detail: 'Keep a 30-day logging streak', icon: '⚡', test: (s) => s.streak >= 30 || s.bestStreak >= 30 },
  { id: 'sharpshooter', title: 'Sharpshooter', detail: 'Hit your calorie goal 7 days', icon: '🎯', test: (s) => s.goalHitDays >= 7 },
  { id: 'century', title: 'Century Club', detail: 'Log 100 meals', icon: '💯', test: (s) => s.totalEntries >= 100 },
  { id: 'hydrated', title: 'Hydrated', detail: 'Drink 100 glasses of water', icon: '💧', test: (s) => s.totalWaterGlasses >= 100 },
  { id: 'unstoppable', title: 'Unstoppable', detail: 'Log 500 meals', icon: '👑', test: (s) => s.totalEntries >= 500 }
];
