<div align="center">

# 📸 SnapCal — Web

**Snap a photo of your food → get calories, portions and macros instantly.**

The installable web version of [SnapCal](https://github.com/sesdses/SnapCal), a Cal AI–style calorie tracker powered by Google Gemini vision.

`PWA` · `Vanilla JS (ES modules)` · `No build step` · `Works on any phone`

</div>

---

## ✨ Features

| | |
|---|---|
| 📸 **AI meal scanning** | Take a photo (or pick from your library) and Gemini identifies every food, estimates portions and returns calories + protein/carbs/fat/fiber/sugar/sodium — with a confidence score per item. |
| ✏️ **Review before saving** | Edit any item (name, portion, macros), remove things the AI got wrong, add missing items, pick the meal type, then save. |
| 🍎 **Calorie dashboard** | Animated calorie ring with remaining budget, eaten vs. burned, live macro bars. |
| 💧 **Water tracking** | One-tap glass counter on the dashboard. |
| 🏃 **Exercise log** | Manually add workouts (the web has no Apple Health access — see below). |
| 🎯 **Smart goals** | Auto-calculate calorie and macro targets from your body profile (Mifflin-St Jeor + activity + goal), or set targets manually. |
| 🔥 **Streaks & achievements** | Logging streak, best streak, goal-hit days, and 8 unlockable badges. |
| 💡 **Daily insights** | Context-aware lines like *"Only 320 kcal left — about 80 min of walking would burn that snack."* |
| 📅 **Diary** | 14-day calendar strip, per-meal sections, day totals, tap for detail, long-press to delete, manual entry fallback. |
| 📈 **Stats** | 7-day calorie chart with goal line, weight trend chart, lifetime totals, achievements grid. |
| ⚖️ **Weight tracking** | Log weight manually, see your trend (kg or lb). |
| 📴 **Offline** | Service-worker-cached app shell — the diary and dashboard work with no connection (only AI scans need the network). |
| 🔐 **Private by design** | Your Gemini API key and diary live in *your browser's* storage. Photos go directly to Google. There is no SnapCal server. |

## 📲 Install on iPhone (no Mac needed)

1. Open the live site in **Safari**.
2. Tap the **Share** button → **Add to Home Screen** → **Add**.
3. Launch it from your home screen — it runs full-screen like a native app.

(Android: Chrome menu → **Install app**.)

## 🧠 How it works

```
   📷 Photo (camera / library)
        │  downscale → JPEG (on-device)
        ▼
   Google Gemini API  ──  structured JSON (responseSchema)
        │  items: name, portion, calories, P/C/F, confidence
        ▼
   ✏️ Review & edit  ──►  💾 localStorage + IndexedDB (photos)
        │                        │
        ▼                        └──► 📊 Dashboard / Diary / Stats
   🔥 Streaks, achievements, insights
```

## 🚀 Run locally

No build step — any static file server works:

```bash
cd SnapCal-Web
python -m http.server 8080
# open http://localhost:8080
```

### Add your Gemini key
Tap the **📷** button → **Connect Gemini**, or go to **Profile → Add key**.

Get a free key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey). The default model is `gemini-3.8-flash`; switchable in Profile.

## 🌐 Deploy (GitHub Pages)

The repo is set up for GitHub Pages with no configuration:

1. Repo **Settings → Pages → Deploy from a branch** → `main` / `(root)`.
2. The site appears at `https://<username>.github.io/SnapCal-Web/`.

Any static host works (Netlify, Vercel, Cloudflare Pages) — it's just files.

## 📁 Project structure

```
SnapCal-Web/
├── index.html              # App shell + tab bar
├── manifest.webmanifest    # PWA manifest (installable)
├── sw.js                   # Service worker (offline shell)
├── css/app.css             # Design system (ported from iOS Theme)
├── icons/                  # Generated PWA icons
├── js/
│   ├── app.js              # Hash router + wiring
│   ├── store.js            # State + localStorage persistence
│   ├── stats.js            # Streaks/insights/achievements (ported StatsCalculator)
│   ├── gemini.js           # Photo → Gemini → structured food JSON
│   ├── photoStore.js       # Thumbnails in IndexedDB
│   ├── ui.js               # DOM helpers, sheets, toasts, dates
│   └── views/              # Dashboard, Scan, Diary, Stats, Profile
└── tools/make_icons.py     # Pure-Python icon generator
```

## 🔒 Privacy

- **Photos** are resized on-device and sent directly to `generativelanguage.googleapis.com`. No SnapCal server exists.
- **API key & diary** stay in your browser's `localStorage`/IndexedDB. Clearing browser data deletes them — use **Profile → Export** for backups.
- ⚠️ On the Gemini **free tier**, Google may use prompts to improve its services (paid tier excludes this).

## 🍎 iOS version

The native SwiftUI version (with Apple Health / Apple Watch sync, Siri-friendly flows) lives in [sesdses/SnapCal](https://github.com/sesdses/SnapCal). This web version trades Health sync for zero-install reach.

## ⚠️ Disclaimer

SnapCal produces **estimates**. Portion sizes and hidden ingredients (oils, butter, sauces) are inherently uncertain. Nothing here is medical or dietary advice.

## License

MIT — see [LICENSE](LICENSE).
