import { eraById } from "../data/eras";
import { createDefaultSaveState } from "./saveStore";
import type { EraId, SaveState } from "../types";

export function markIntroComplete(saveState: SaveState): SaveState {
  return {
    ...saveState,
    introCompleted: true,
    currentLocation: "hub",
  };
}

export function recordCapture(saveState: SaveState, creatureId: string, rewardValue: number): SaveState {
  const alreadyCaptured = saveState.capturedCreatures.includes(creatureId);
  const researchGain = alreadyCaptured ? 1 : rewardValue;
  const capturedCreatures = alreadyCaptured
    ? saveState.capturedCreatures
    : [...saveState.capturedCreatures, creatureId];

  const hubCaptures = saveState.currentLocation === "hub" && !alreadyCaptured
    ? saveState.hubCreaturesCaptured + 1
    : saveState.hubCreaturesCaptured;

  const unlockedRifts = new Set(saveState.unlockedRifts);
  if (
    saveState.completedMissions.includes("archean") &&
    hubCaptures >= 3
  ) {
    unlockedRifts.add("cambrian");
  }

  return {
    ...saveState,
    capturedCreatures,
    researchPoints: saveState.researchPoints + researchGain,
    hubCreaturesCaptured: hubCaptures,
    unlockedRifts: [...unlockedRifts],
  };
}

export function completeMission(saveState: SaveState, eraId: EraId): SaveState {
  const era = eraById.get(eraId);
  if (!era) {
    return saveState;
  }

  const completedMissions = saveState.completedMissions.includes(eraId)
    ? saveState.completedMissions
    : [...saveState.completedMissions, eraId];

  const recoveredParts = saveState.recoveredParts.includes(eraId)
    ? saveState.recoveredParts
    : [...saveState.recoveredParts, eraId];

  const hubCorruptionStage = Math.min(2, saveState.hubCorruptionStage + era.hubCorruptionDelta);

  const nextState: SaveState = {
    ...saveState,
    currentLocation: "hub",
    completedMissions,
    recoveredParts,
    hubCorruptionStage,
    researchPoints: saveState.researchPoints + 4,
    hasBubbleGun: saveState.hasBubbleGun || eraId === "archean",
    endingUnlocked: saveState.endingUnlocked || eraId === "cambrian",
  };

  if (eraId === "archean") {
    return {
      ...nextState,
      unlockedRifts: [...new Set(nextState.unlockedRifts)],
    };
  }

  return nextState;
}

export function canEnterRift(saveState: SaveState, eraId: EraId): boolean {
  if (!saveState.unlockedRifts.includes(eraId)) {
    return false;
  }
  const era = eraById.get(eraId);
  if (!era) {
    return false;
  }
  const requiredMissions = era.unlockRequirement.requiredMissions ?? [];
  const missionGate = requiredMissions.every((missionId) => saveState.completedMissions.includes(missionId));
  const captureGate =
    saveState.hubCreaturesCaptured >= (era.unlockRequirement.requiredCaptures ?? 0);

  return missionGate && captureGate;
}

export function beginLocation(saveState: SaveState, location: SaveState["currentLocation"]): SaveState {
  return {
    ...saveState,
    currentLocation: location,
  };
}

export function createNewTimeline(): SaveState {
  return createDefaultSaveState();
}
