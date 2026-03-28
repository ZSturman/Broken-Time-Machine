# Migration Notes

## Repository restructuring

The repo used to center on a single directory named `BTM_Game`, which contained the Python/Pygame side-scrolling prototype.

It is now split into:

- `V1_SideScroller/`: preserved 2D prototype
- `BTM_3D_Browser/`: active browser game

## What changed

- platform target moved from local Python desktop execution to browser-based WebGL
- camera changed from 2D side view to third-person 3D
- UI changed from in-engine 2D drawing to DOM/CSS overlays
- progression moved from tilemap-driven levels to authored 3D hub and mission spaces
- save data moved to browser storage
- content contracts were formalized into typed manifests and validation

## What stayed the same

- the Broken Time Machine premise
- Dr. Chronos as the scientist contact
- prehistoric retrieval missions and present-day hub escalation
- Bubble Gun creature capture loop
- upgrade-driven progression
- the comedic “serious science, ridiculous disaster” tone

## Current implementation scope

The 3D browser game is a vertical slice, not the entire planned campaign.

Implemented:

- lab intro
- present-day hub with staged corruption
- Archean mission
- Cambrian mission
- save persistence
- upgrades
- documentation and testable data contracts

Future expansions can add more eras without replacing the current schema or hub progression model.
