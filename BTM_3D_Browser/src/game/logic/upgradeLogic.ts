import type { SaveState, UpgradeKey } from "../types";

export interface UpgradeDefinition {
  key: UpgradeKey;
  label: string;
  description: string;
  maxLevel: number;
  cost: number;
}

export const upgradeDefinitions: UpgradeDefinition[] = [
  {
    key: "capturePower",
    label: "Bubble Compression",
    description: "Improves capture power so the Bubble Gun can contain larger, angrier mistakes.",
    maxLevel: 3,
    cost: 3,
  },
  {
    key: "movement",
    label: "Pajama Aerodynamics",
    description: "Add a scientifically suspicious speed boost to your field assignment slippers.",
    maxLevel: 3,
    cost: 3,
  },
  {
    key: "dodge",
    label: "Emergency Sidestep",
    description: "Shortens dodge cooldown and stretches the panic slide a little farther.",
    maxLevel: 2,
    cost: 3,
  },
  {
    key: "oxygen",
    label: "Questionable Scuba Rig",
    description: "Increases how long you can stay underwater before the scientist starts improvising a eulogy.",
    maxLevel: 3,
    cost: 3,
  },
  {
    key: "hazardResistance",
    label: "Hazard Insoles",
    description: "Cuts down on tar-pit slowdown and the general indignity of prehistoric muck.",
    maxLevel: 2,
    cost: 3,
  },
];

export const upgradeByKey = new Map(upgradeDefinitions.map((upgrade) => [upgrade.key, upgrade]));

export function canUpgrade(saveState: SaveState, key: UpgradeKey): boolean {
  const upgrade = upgradeByKey.get(key);
  if (!upgrade) {
    return false;
  }
  return (
    saveState.researchPoints >= upgrade.cost &&
    saveState.upgrades[key] < upgrade.maxLevel
  );
}

export function purchaseUpgrade(saveState: SaveState, key: UpgradeKey): SaveState {
  const upgrade = upgradeByKey.get(key);
  if (!upgrade || !canUpgrade(saveState, key)) {
    return saveState;
  }

  return {
    ...saveState,
    researchPoints: saveState.researchPoints - upgrade.cost,
    upgrades: {
      ...saveState.upgrades,
      [key]: saveState.upgrades[key] + 1,
    },
  };
}

export function getMovementMultiplier(saveState: SaveState): number {
  return 1 + saveState.upgrades.movement * 0.16;
}

export function getDodgeDistance(saveState: SaveState): number {
  return 6 + saveState.upgrades.dodge * 1.75;
}

export function getDodgeCooldown(saveState: SaveState): number {
  return Math.max(1.15, 1.9 - saveState.upgrades.dodge * 0.35);
}

export function getOxygenCapacity(saveState: SaveState): number {
  return 10 + saveState.upgrades.oxygen * 4;
}

export function getTarSlowMultiplier(saveState: SaveState): number {
  return Math.min(0.9, 0.45 + saveState.upgrades.hazardResistance * 0.2);
}
