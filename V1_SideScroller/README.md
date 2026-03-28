# Broken Time Machine V1 Side Scroller

This directory preserves the original 2D Python/Pygame prototype of Broken Time Machine.

It is intentionally kept as a legacy reference build while the active project moved to the browser-based 3D version in `../BTM_3D_Browser`.

## How to Run

```bash
cd V1_SideScroller
pip install -r requirements.txt
python main.py
```

## What this prototype includes

- 2D side-scrolling movement and combat
- an Archean tutorial mission
- a lab hub with Dr. Chronos and an upgrade station
- a Cambrian underwater mission
- procedural visuals without external art dependencies

## Controls

| Action        | Key / Button                     |
|---------------|----------------------------------|
| Move          | WASD or Arrow Keys               |
| Jump          | Space                            |
| Dash          | Shift                            |
| Shoot Bubble  | Left Mouse Click                 |
| Melee Attack  | F                                |
| Interact      | E                                |
| Inventory     | TAB                              |
| Pause         | ESC                              |
| Enter Rift    | W / Up while standing on a rift  |

## Original flow

### Archean tutorial

- learn movement and jumping
- find the Bubble Gun
- recover the first machine piece
- outrun rising lava to the rift

### Present-day lab hub

- talk to Dr. Chronos
- spend Research Points at the Upgrade Station
- unlock the next mission

### Cambrian mission

- explore underwater while managing air
- capture prehistoric creatures
- retrieve another machine piece
- return to the lab

## Layout

```text
V1_SideScroller/
├── main.py
├── engine/
├── entities/
├── systems/
├── levels/
└── data/levels/
```

## Status

This prototype is preserved as V1 and is no longer the primary game target. New implementation work should go into the Babylon.js browser version instead.
