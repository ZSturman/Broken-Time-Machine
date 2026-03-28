import { describe, expect, it } from "vitest";

import { creatureDefinitions } from "../src/game/data/creatures";
import { eraManifests } from "../src/game/data/eras";
import { resolveCaptureAttempt } from "../src/game/logic/captureLogic";
import {
  beginLocation,
  canEnterRift,
  completeMission,
  markIntroComplete,
  recordCapture,
} from "../src/game/logic/gameProgression";
import { validateGameData } from "../src/game/logic/manifestValidation";
import {
  createDefaultSaveState,
  loadSaveState,
  persistSaveState,
  resetSaveState,
  type StorageLike,
} from "../src/game/logic/saveStore";
import { canUpgrade, purchaseUpgrade } from "../src/game/logic/upgradeLogic";

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem(key) {
      return store.get(key) ?? null;
    },
    setItem(key, value) {
      store.set(key, value);
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

describe("manifest validation", () => {
  it("accepts the authored era and creature data", () => {
    expect(() => validateGameData(eraManifests, creatureDefinitions)).not.toThrow();
  });
});

describe("save state persistence", () => {
  it("round-trips save data through storage", () => {
    const storage = createMemoryStorage();
    const defaultState = createDefaultSaveState();
    const updated = {
      ...defaultState,
      introCompleted: true,
      researchPoints: 7,
      capturedCreatures: ["hub-micro-raptor"],
    };

    persistSaveState(storage, updated);
    expect(loadSaveState(storage)).toMatchObject(updated);

    const reset = resetSaveState(storage);
    expect(reset).toMatchObject(createDefaultSaveState());
  });
});

describe("capture and upgrade rules", () => {
  it("triggers aggro when a predatory creature is too large for the current bubble tier", () => {
    const saveState = createDefaultSaveState();
    const anomalocaris = creatureDefinitions.find((creature) => creature.id === "cambrian-anomalocaris");
    const outcome = resolveCaptureAttempt(saveState, anomalocaris, 8);
    expect(outcome.success).toBe(false);
    expect(outcome.reason).toBe("too_large");
    expect(outcome.aggroTriggered).toBe(true);
  });

  it("spends research points on a legal upgrade purchase", () => {
    let saveState = createDefaultSaveState();
    saveState = { ...saveState, researchPoints: 6 };
    expect(canUpgrade(saveState, "movement")).toBe(true);
    const upgraded = purchaseUpgrade(saveState, "movement");
    expect(upgraded.upgrades.movement).toBe(1);
    expect(upgraded.researchPoints).toBe(3);
  });
});

describe("vertical slice progression", () => {
  it("unlocks the cambrian rift after the archean mission and three hub captures", () => {
    let saveState = createDefaultSaveState();
    saveState = markIntroComplete(saveState);
    saveState = completeMission(saveState, "archean");
    expect(saveState.hasBubbleGun).toBe(true);
    expect(saveState.hubCorruptionStage).toBe(1);
    expect(canEnterRift(saveState, "cambrian")).toBe(false);

    saveState = beginLocation(saveState, "hub");
    saveState = recordCapture(saveState, "hub-micro-raptor", 3);
    saveState = recordCapture(saveState, "hub-puddle-hopper", 3);
    saveState = recordCapture(saveState, "hub-mammoth-pigeon", 4);
    expect(saveState.hubCreaturesCaptured).toBe(3);
    expect(canEnterRift(saveState, "cambrian")).toBe(true);

    saveState = completeMission(saveState, "cambrian");
    expect(saveState.completedMissions).toEqual(["archean", "cambrian"]);
    expect(saveState.hubCorruptionStage).toBe(2);
    expect(saveState.endingUnlocked).toBe(true);
    expect(saveState.currentLocation).toBe("hub");
  });
});
