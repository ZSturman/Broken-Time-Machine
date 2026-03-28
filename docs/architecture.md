# Architecture Overview

## App stack

- runtime: Babylon.js
- tooling: Vite + TypeScript
- UI: HTML/CSS overlays rendered outside the canvas
- tests: Vitest for data and progression logic
- persistence: `localStorage`

## Runtime layout

The browser build is driven by one main runtime class, `BrokenTimeMachineGame`, which owns:

- engine and Babylon scene creation
- the third-person player actor
- location loading for lab intro, hub, Archean, and Cambrian
- dialogue, pause, upgrade, and finale flow states
- creature spawning, capture resolution, hazards, and mission state
- camera follow logic and per-frame updates
- save-state persistence and UI rendering

## Data-first systems

The game logic is kept intentionally data-driven so later eras can plug into the same framework.

- `src/game/data/eras.ts` defines mission structure, hazards, spawn points, and return behavior.
- `src/game/data/creatures.ts` defines spawn rules, reward values, aggression, and capture requirements.
- `src/game/logic/manifestValidation.ts` rejects malformed content on startup.
- `src/game/logic/gameProgression.ts` updates unlocks, recovered shards, hub corruption stage, and research progression.
- `src/game/logic/saveStore.ts` centralizes save serialization and reset behavior.
- `src/game/logic/upgradeLogic.ts` and `captureLogic.ts` provide reusable gameplay calculations that are also testable without Babylon.

## Scene flow

The slice is built around a clear loop:

1. boot into menu
2. start or continue timeline
3. escape the damaged lab
4. enter the present-day hub
5. complete the Archean retrieval mission
6. return to the hub with the Bubble Gun unlocked
7. capture escaped creatures to unlock Cambrian
8. complete the Cambrian retrieval mission
9. return to a more corrupted hub and end the slice in a stronger “history is still busted” state

## UI strategy

UI stays outside the WebGL canvas so the game can use web-native layout and responsive behavior for:

- HUD stats
- objectives
- prompts
- dialogue boxes
- field log / inventory
- upgrade station
- menu, pause, and finale panels

This keeps the gameplay render loop separate from interface layout and makes the browser build easier to extend.
