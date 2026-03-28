# Broken Time Machine

Broken Time Machine is now organized as a two-track repo:

- `BTM_3D_Browser/`: the active Babylon.js + TypeScript browser game.
- `V1_SideScroller/`: the preserved Python/Pygame side-scrolling prototype.
- `docs/`: architecture, gameplay, schema, and migration notes.
- `_original_design/`: archived concept writing and legacy Unity reference material.

## Active Build: `BTM_3D_Browser`

This is the current vertical-slice target: a third-person 3D browser adventure where an underqualified lab assistant fixes history one prehistoric retrieval job at a time.

### Features in the current 3D slice

- main menu and browser boot flow
- lab intro tutorial
- evolving present-day hub with staged corruption
- Archean retrieval mission with lava escape sequence
- hub creature capture loop with research-point upgrades
- Cambrian dive mission with oxygen pressure and oversized creature aggro
- HTML/CSS overlays for HUD, dialogue, field log, pause, and upgrade station
- local save persistence with manifest validation and gameplay logic tests

### Run locally

```bash
cd BTM_3D_Browser
npm install
npm run dev
```

### Build and test

```bash
cd BTM_3D_Browser
npm run test
npm run build
```

## Legacy Build: `V1_SideScroller`

This is the frozen 2D Python prototype preserved for reference and comparison. It is still runnable as its own self-contained prototype.

```bash
cd V1_SideScroller
pip install -r requirements.txt
python main.py
```

## Docs

- `docs/architecture.md`: runtime layout, scene flow, and major systems
- `docs/gameplay-loop.md`: story beats, progression rhythm, and player-facing flow
- `docs/content-schema.md`: data contracts for eras, creatures, missions, and saves
- `docs/migration-notes.md`: what changed from the side scroller to the browser version

## Project direction

The browser game is intentionally a polished vertical slice rather than a full content-complete campaign. The repo is now set up so more eras, hazards, upgrades, and hub corruption stages can be added without changing the core data contracts.
