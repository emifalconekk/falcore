# AGENTS.md · Falcore

Personal training panel: running (Garmin), gym (openGym), sleep and weight, with an AI coach. One user, on an iPhone, as a PWA.

## Map
- `packages/core/`: pure TypeScript calculations (VDOT, zones, paces, streaks, calories, sleep). No I/O.
- `packages/scriptable/`: runs the widgets inside Scriptable on the iPhone (`docs/ios.md`).
- `worker/`: Cloudflare Worker (Hono). API under `/api`, D1 database, cron sync, AI chats. Also serves `web/dist`.
- `web/`: React + Vite PWA. Screens follow the approved mocks (OLED black, glass cards, SVG icons).
- `ios/`: stored SwiftUI companion app with widgets; built only on GitHub's Macs (`docs/ios.md`).
- `docs/`: decisions and how-tos.

## Commands
- `npm run check`: lint, typecheck, build and tests for every workspace. CI runs exactly this.
- `npm run dev -w web` and `npm run dev -w worker`: local web and API.
- `npx playwright test -c web`: screen tests at 390×844.

## How to work
- One issue, one branch, one PR per task, linked with `Closes #n`. Labels and milestone on every issue.
- **TDD:** the test fails first for the expected reason, then the minimal change that makes it pass.
- Do not edit existing tests to make them pass. If a test looks wrong, say so.
- "Done" only with evidence: `npm run check` green, output in the PR.
- Small commits in English, imperative mood ("Add VDOT calculation").
- The plan is approved per block, not per task. Merge when CI is green.

## Project rules
- Whatever can be calculated is calculated in `packages/core`. The AI explains, converses and proposes; it never invents a number.
- Simplest version first.
- The gym is not prescribed: openGym owns progression. The coach reads weights and reps and, only when asked, proposes one line that Emilio accepts with a tap; it lands as the exercise's note in openGym and Emilio changes the weight himself.
- No personal data in the repo: tests and fixtures use invented data.
- Keys only in Cloudflare secrets, GitHub Secrets or a git-ignored `.dev.vars`. Never in code, commits or messages.
- UI copy in Spanish (rioplatense); units km, min/km, km/h, °C, kg. Everything else in English.

## Quality
- Names that say what they do, in the domain's language.
- Small functions with one job. No dead or duplicated code.
- Comments only to explain why.
