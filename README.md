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
    <td align="center"><img src="docs/screens/today.png" width="200" alt="Today screen"><br><sub><b>Today</b> · the run, street or treadmill</sub></td>
    <td align="center"><img src="docs/screens/calendar.png" width="200" alt="Calendar screen"><br><sub><b>Calendar</b> · the plan, week by week</sub></td>
    <td align="center"><img src="docs/screens/progress.png" width="200" alt="Progress screen"><br><sub><b>Progress</b> · VDOT, pace at a fixed HR and where you ran</sub></td>
    <td align="center"><img src="docs/screens/sleep.png" width="200" alt="Sleep screen"><br><sub><b>Sleep</b> · last night and the schedule</sub></td>
  </tr>
</table>

<p align="center"><sub>All data in the screenshots is invented.</sub></p>

## Why it exists

Garmin Connect shows everything and decides nothing. Falcore takes the same data and answers three questions every morning:

1. **What do I run today?** Street and treadmill versions, sent to the watch in one tap, at the best hour of the forecast.
2. **Am I getting fitter?** VDOT against each race goal, and pace at a fixed heart rate: if it drops month after month, the aerobic base is growing.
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

VDOT, Daniels paces, training load and the plan's rules live in `packages/core`, with unit tests. The coach reads them through typed tools (`get_days`, `get_plan`, `get_activities`) and cannot change the plan by itself.

## What's inside

| Screen | What it does |
|---|---|
| **Today** | The run in street and treadmill versions, best hour by forecast, one tap to the Garmin watch, VDOT gauge per goal |
| **Calendar** | The plan week by week; move a run and get the reason when a day breaks a rule |
| **Coach** | Free chat, a talk per run, and a summary every Sunday |
| **Progress** | VDOT trend, race predictions, Daniels paces, pace at a fixed HR, weekly km, load, and a heat map of every street run over the streets of the city (OpenFreeMap) |
| **Sleep** | Score, stages, HRV and resting HR, plus a bedtime plan that moves 20 minutes every 3 days |
| **Gym** | Sessions from openGym; progression stays in openGym, never prescribed here |
| **Widgets** | A small SwiftUI app puts the day on the home and lock screens ([how to install it](docs/ios.md)) |
| **Notices** | Analysis ready, a reading out of your range, time to sleep, rain or storm: at most one per sync |

## Built to cost almost nothing

- **Cloudflare free tier:** Workers, D1 and KV. Each table is copied to KV once a day.
- **Hard AI budget:** Claude Sonnet 5.5, switching to Haiku 5.5 from 4 USD and stopping at 5 USD a month.
- **Works offline:** the last data stays on the phone when the API is down.

## Stack

| Piece | Choice |
|---|---|
| App | React 19 + Vite + TypeScript, installable PWA |
| Widgets | SwiftUI + WidgetKit, built and tested on GitHub's Macs |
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
