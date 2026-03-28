import type { CreatureDefinition, EraManifest, HazardDefinition, MissionObjective, Vec3Like } from "../types";

const OBJECTIVE_TYPES = new Set([
  "retrieve_part",
  "capture_targets",
  "escape_sequence",
  "auto_return",
]);

const HAZARD_TYPES = new Set(["tar_pit", "lava_wave", "oxygen_drain", "temporal_static"]);

function ensureFiniteVector(name: string, value: Vec3Like): void {
  if (![value.x, value.y, value.z].every((axis) => Number.isFinite(axis))) {
    throw new Error(`${name} must contain finite x/y/z values.`);
  }
}

function validateObjectives(era: EraManifest): void {
  const ids = new Set<string>();
  era.objectives.forEach((objective: MissionObjective) => {
    if (!objective.id.trim()) {
      throw new Error(`Era "${era.id}" contains an objective without an id.`);
    }
    if (ids.has(objective.id)) {
      throw new Error(`Era "${era.id}" has duplicate objective id "${objective.id}".`);
    }
    ids.add(objective.id);
    if (!OBJECTIVE_TYPES.has(objective.type)) {
      throw new Error(`Era "${era.id}" has unsupported objective type "${objective.type}".`);
    }
    if (objective.type === "capture_targets" && (!objective.requiredCount || objective.requiredCount < 1)) {
      throw new Error(`Era "${era.id}" capture objective "${objective.id}" must require at least one target.`);
    }
    if (objective.type === "escape_sequence" && (!objective.countdownSeconds || objective.countdownSeconds <= 0)) {
      throw new Error(`Era "${era.id}" escape objective "${objective.id}" needs a positive countdown.`);
    }
  });
}

function validateHazards(era: EraManifest): void {
  era.hazards.forEach((hazard: HazardDefinition) => {
    if (!HAZARD_TYPES.has(hazard.type)) {
      throw new Error(`Era "${era.id}" has unsupported hazard type "${hazard.type}".`);
    }
    if (hazard.radius <= 0) {
      throw new Error(`Hazard "${hazard.id}" in era "${era.id}" must have a positive radius.`);
    }
    ensureFiniteVector(`Hazard "${hazard.id}"`, hazard.position);
  });
}

export function validateEraManifest(era: EraManifest): void {
  if (!era.id.trim()) {
    throw new Error("Era manifest id is required.");
  }
  if (!era.displayTitle.trim()) {
    throw new Error(`Era "${era.id}" displayTitle is required.`);
  }
  ensureFiniteVector(`Era "${era.id}" player spawn`, era.spawnPoints.player);
  ensureFiniteVector(`Era "${era.id}" objective spawn`, era.spawnPoints.objective);
  ensureFiniteVector(`Era "${era.id}" return portal spawn`, era.spawnPoints.returnPortal);
  validateObjectives(era);
  validateHazards(era);
}

export function validateCreatureDefinition(creature: CreatureDefinition): void {
  if (!creature.id.trim()) {
    throw new Error("Creature id is required.");
  }
  if (creature.captureRequirement < 1) {
    throw new Error(`Creature "${creature.id}" must require at least capture tier 1.`);
  }
  if (creature.rewardValue < 1) {
    throw new Error(`Creature "${creature.id}" must reward at least one research point.`);
  }
  if (creature.spawnRules.length === 0) {
    throw new Error(`Creature "${creature.id}" must define at least one spawn rule.`);
  }
  creature.spawnRules.forEach((rule, index) => {
    if (rule.count < 1) {
      throw new Error(`Creature "${creature.id}" spawn rule ${index} must spawn at least one actor.`);
    }
    if (rule.patrolRadius < 0) {
      throw new Error(`Creature "${creature.id}" spawn rule ${index} must not use a negative patrol radius.`);
    }
    ensureFiniteVector(`Creature "${creature.id}" spawn rule ${index}`, rule.position);
  });
}

export function validateGameData(eras: EraManifest[], creatures: CreatureDefinition[]): void {
  const eraIds = new Set<string>();
  eras.forEach((era) => {
    validateEraManifest(era);
    if (eraIds.has(era.id)) {
      throw new Error(`Duplicate era id "${era.id}".`);
    }
    eraIds.add(era.id);
  });

  const creatureIds = new Set<string>();
  creatures.forEach((creature) => {
    validateCreatureDefinition(creature);
    if (creatureIds.has(creature.id)) {
      throw new Error(`Duplicate creature id "${creature.id}".`);
    }
    creatureIds.add(creature.id);
  });
}
