# Content Schema

## `EraManifest`

Each playable era mission is described by:

- `id`: unique era key
- `displayTitle`: player-facing mission name
- `summary`: short tonal setup for dialogue or mission brief
- `environmentPreset`: rendering and hazard theme
- `unlockRequirement`: required missions and optional hub capture gate
- `spawnPoints`: player start, objective item, and return portal positions
- `hazards`: authored hazard zones
- `objectives`: supported mission objective descriptors
- `completionReturnTarget`: current slice always returns to `hub`
- `hubCorruptionDelta`: how much the hub worsens on mission completion

## `MissionObjective`

Supported objective types:

- `retrieve_part`
- `capture_targets`
- `escape_sequence`
- `auto_return`

Optional fields:

- `requiredCount` for capture objectives
- `countdownSeconds` for escape sequences
- `targetId` for named interactables or mission items
- `optional` for secondary goals that should not block mission completion

## `CreatureDefinition`

Each creature definition contains:

- `id` and `displayName`
- `era`
- `sizeTier`
- `aggressionProfile`
- `locomotionProfile`
- `captureRequirement`
- `rewardValue`
- `speed`
- `color`
- `spawnRules`

Each spawn rule contains:

- `location`
- `position`
- `count`
- `patrolRadius`
- optional hub-stage bounds

## `SaveState`

Persistent save data tracks:

- completed missions
- recovered machine shards
- unlocked rifts
- captured creature ids
- hub corruption stage
- research points
- hub creature capture count
- Bubble Gun unlock
- intro completion flag
- ending unlock flag
- upgrade levels
- basic player settings

## Validation strategy

Startup validation rejects:

- duplicate era ids
- duplicate creature ids
- unsupported hazard or objective types
- non-finite spawn or hazard positions
- missing or invalid counts on objective requirements
- empty spawn rules

The goal is for broken content to fail immediately during boot or tests rather than producing silent runtime bugs.
