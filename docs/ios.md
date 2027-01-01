# iPhone widgets

The widgets Emilio uses run in [Scriptable](https://apps.apple.com/uy/app/scriptable/id1405459188), which is free and never expires.

- Ajustes → Widgets del iPhone: tapping a widget copies its whole script, connected and in the chosen style, to paste in a new Scriptable script.
- A name in Scriptable's Parameter (`sueno`, or `sueno claro` with a style) wins over the script's own widget.
- `packages/core/src/widgets/` draws every widget as plain shapes. The panel shows them as SVG and `packages/scriptable/` paints them on the iPhone, so a widget is written once.
- The pasted code downloads `/widgets.js` from the panel and keeps a copy, so design changes arrive without pasting again.
- A tap runs the iPhone shortcut named `Falcore`, whose only action is Abrir URL with `webapp://<panel host>/`. That opens the web app added to the home screen. Apple does not document the link and only Shortcuts can open it: Safari says the address is invalid. If iOS drops it, set `widget.url` to the panel's `https` address in `packages/scriptable/src/widget.ts`.
- Each script's key can only read `GET /api/native/today`. It renews itself while in use; Desconectar stops them all.

To add a widget, add one entry to `home.ts` or `lock.ts` and run the tests: they check that it fits its frame with full and empty data.

# Falcore Widgets, the native iPhone app

Stored, not in use: with a free Apple ID it expires every 7 days.

A small SwiftUI app whose only job is widgets on the home and lock screens. The PWA stays the main app: if the native one expires, nothing else breaks.

## Install it

1. Set up [SideStore](https://docs.sidestore.io) on the iPhone. It needs a computer once.
2. Download `Falcore.ipa` from the latest `ios-v…` release and open it with SideStore. Keep app extensions when it asks: they are the widgets.
3. In the panel, go to Ajustes → Widgets del iPhone → Tengo la app Falcore Widgets → Conectar la app, then Abrir Falcore Widgets.
4. Hold the home screen, tap Editar and look for Falcore.

With a free Apple ID the signature lasts 7 days. SideStore renews it from the iPhone.

## How it works

- `ios/project.yml` describes the project; XcodeGen makes the `.xcodeproj`, which is not committed.
- The widgets read `GET /api/native/today` with a token that can read nothing else. Desconectar in Ajustes stops it.
- They refresh every 30 minutes at most (iOS decides the exact moment). Offline they keep the last answer and mark its date.
- SideStore adds the team's id to the App Group, so the app reads the group's real name from its own signature.

## Weight stays on the Shortcut

The app does not read Apple Health. SideStore drops the HealthKit permission when it signs with a free Apple ID, so weight keeps arriving through the iOS Shortcut that posts to `/api/weight`.

## Work on it without a Mac

`.github/workflows/ios.yml` runs on every pull request that touches `ios/`: it tests the app, draws every widget to the `pictures` artifact and packs an unsigned IPA. A tag `ios-v1.0.0` publishes the release.
