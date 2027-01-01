<p align="center">
  <img src="docs/banner.svg" alt="Falcore: train against your own baseline" width="100%">
</p>

<p align="center">
  <a href="https://github.com/emifalconekk/falcore/actions/workflows/ci.yml"><img src="https://github.com/emifalconekk/falcore/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/emifalconekk/falcore/actions/workflows/deploy.yml"><img src="https://github.com/emifalconekk/falcore/actions/workflows/deploy.yml/badge.svg" alt="Deploy"></a>
  <img src="https://img.shields.io/badge/React_19-PWA-0a84ff?logo=react&logoColor=white" alt="React 19 PWA">
  <img src="https://img.shields.io/badge/Cloudflare-Workers_%2B_D1-f38020?logo=cloudflare&logoColor=white" alt="Cloudflare Workers and D1">
  <img src="https://img.shields.io/badge/Claude-Sonnet_5.5-d97757?logo=anthropic&logoColor=white" alt="Claude Sonnet 5.5">
  <img src="https://img.shields.io/badge/license-MIT-34d058" alt="MIT license">
</p>

<p align="center">
  <b>One runner. One phone. Every number computed, never guessed.</b><br>
  Garmin runs, openGym lifts, sleep and recovery in one installable app,<br>
  with an AI coach that explains the data and proposes changes, but never invents a figure.
</p>

---

<table>
  <tr>
    <td align="center"><img src="docs/screens/today.png" width="240" alt="Today screen"><br><sub><b>Today</b> · the run, street or treadmill</sub></td>
    <td align="center"><img src="docs/screens/calendar.png" width="240" alt="Calendar screen"><br><sub><b>Calendar</b> · each activity as a coloured label</sub></td>
    <td align="center"><img src="docs/screens/coach.png" width="240" alt="Coach screen"><br><sub><b>Coach</b> · explains a run with its real numbers</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screens/progress.png" width="240" alt="Progress screen"><br><sub><b>Progress</b> · VDOT, aerobic efficiency and goals</sub></td>
    <td align="center"><img src="docs/screens/sleep.png" width="240" alt="Sleep screen"><br><sub><b>Sleep</b> · last night and your sleep goals</sub></td>
    <td align="center"><img src="docs/screens/widgets.png" width="240" alt="Widgets screen"><br><sub><b>Widgets</b> · the day on the home and lock screens</sub></td>
  </tr>
</table>

<p align="center"><sub>All data in the screenshots is invented.</sub></p>

## Why it exists

Garmin Connect shows everything and decides nothing. Falcore takes the same data and answers three questions every morning:

1. **What do I run today?** Street and treadmill versions, sent to the watch in one tap, at the best hour of the forecast.
2. **Am I getting fitter?** VDOT measured from hard efforts, with its margin of error, against each race goal. Easy runs count another way: pace at a fixed heart rate and efficiency in zone 2.
3. **Did I recover?** Sleep, HRV, resting HR and Body Battery, each read against your own normal range, not a population average.

## The rule that shapes everything

> **If code can calculate it, code calculates it. The AI only explains, talks and proposes.**

```mermaid
flowchart LR
    G[Garmin watch] --> S
    O[openGym] --> S
    W[Weather forecast] --> S
    S[Sync every 30 min<br/>Cloudflare cron] --> C[packages/core<br/>pure TypeScript, tested]
    C --> D[(D1)]
    D --> A[PWA on the iPhone]
    D --> T[Typed tools]
    T --> M[Claude coach]
    M -->|explains and proposes| A
```

VDOT, Daniels paces, training load and the plan's rules live in `packages/core`, with unit tests. The coach reads them through typed tools (`get_days`, `get_plan`, `get_activities`, `get_forecast`, `get_gym`). To touch the plan, the watch or the gym it shows a card, and nothing changes until you tap it.

## What's inside

| Screen | What it does |
|---|---|
| **Today** | The run in street and treadmill versions, best hour by forecast, one tap to the Garmin watch, VDOT gauge per goal |
| **Calendar** | The month with a coloured label per activity (easy, long, quality, test, gym); move a run and get the reason when a day breaks a rule |
| **Coach** | Free chat, a talk per run and a summary every Sunday, with the app's own charts inside the answer. It can build an extra run and send it to the watch, or leave a note on a gym exercise, always after your tap |
| **Progress** | VDOT trend, race and sleep goals, race predictions, Daniels paces, zone 2 efficiency, pace at a fixed HR, weekly km, load, and a heat map of every street run over the streets of the city (OpenFreeMap) |
| **Sleep** | Score, stages, HRV and resting HR, plus your own goals (hours, score, bedtime, waking, regularity) with their streaks |
| **Gym** | Sessions from openGym; progression stays in openGym, never prescribed here |
| **Widgets** | The day on the home and lock screens through [Scriptable](https://scriptable.app), in several styles: pick one in the app, paste it once, and later design changes arrive by themselves ([how they work](docs/ios.md)) |
| **Notices** | Analysis ready, a reading out of your range, time to sleep, rain or storm: at most one per sync |

## Built to cost almost nothing

- **Cloudflare free tier:** Workers, D1 and KV. Each table is copied to KV once a day.
- **Hard AI budget:** Claude Sonnet 5.5, switching to Haiku 5.5 from 4 USD and stopping at 5 USD a month.
- **Works offline:** the last data stays on the phone when the API is down.

## Stack

| Piece | Choice |
|---|---|
| App | React 19 + Vite + TypeScript, installable PWA |
| Widgets | Scriptable scripts drawn from `packages/core`; a SwiftUI version is stored in `ios/` |
| API | Cloudflare Workers + Hono |
| Data | Cloudflare D1 (SQLite) + daily KV backups |
| Calculations | `packages/core`, pure TypeScript with tests |
| AI | Claude (Anthropic SDK) with typed tools and a monthly cost cap |
| CI/CD | GitHub Actions: lint, typecheck, unit and screen tests (Playwright), deploy to Cloudflare |

## Personal data stays out of this repo

The plan, heart-rate zones, goals and coach context are data, not code. They live in a git-ignored `personal/` folder and are loaded with:

```bash
node scripts/seed-personal.mjs --remote
```

## Run it locally

```bash
npm ci
npm run check        # lint, typecheck, build and tests
npm run dev -w web   # the app
npm run dev -w worker
```

To run a second worktree at the same time, give its worker another port and point its web to it, or the web silently talks to the first worker:

```powershell
npm run dev -w worker -- --port 8788
$env:API_PORT=8788; npm run dev -w web   # in another terminal
```

Open the second app in a private window: both share the `localhost` session cookie. Run the screen tests in one worktree at a time, because they always use port 4173.

Secrets for `wrangler dev` go in `worker/.dev.vars` (git-ignored): `SETUP_CODE`, `WEIGHT_TOKEN`, `GARMIN_KEY`, `OPENGYM_TOKEN`, `ANTHROPIC_API_KEY`.

Requires Node 22+. All data in tests and screenshots is invented.

## License

MIT
