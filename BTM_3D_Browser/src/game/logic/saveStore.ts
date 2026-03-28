import type { SaveState, SettingsState, UpgradeState } from "../types";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export const SAVE_KEY = "broken-time-machine-save-v1";

export const defaultUpgradeState = (): UpgradeState => ({
  capturePower: 1,
  movement: 0,
  dodge: 0,
  oxygen: 0,
  hazardResistance: 0,
});

export const defaultSettingsState = (): SettingsState => ({
  desktopPromptDismissed: false,
  masterVolume: 0.75,
});

export const createDefaultSaveState = (): SaveState => ({
  version: 1,
  currentLocation: "lab_intro",
  completedMissions: [],
  recoveredParts: [],
  unlockedRifts: ["archean"],
  capturedCreatures: [],
  hubCorruptionStage: 0,
  researchPoints: 0,
  hubCreaturesCaptured: 0,
  hasBubbleGun: false,
  introCompleted: false,
  endingUnlocked: false,
  upgrades: defaultUpgradeState(),
  settings: defaultSettingsState(),
});

export const serializeSaveState = (saveState: SaveState): string =>
  JSON.stringify(saveState, null, 2);

export function parseSaveState(raw: string | null): SaveState {
  if (!raw) {
    return createDefaultSaveState();
  }

  try {
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    return {
      ...createDefaultSaveState(),
      ...parsed,
      upgrades: {
        ...defaultUpgradeState(),
        ...parsed.upgrades,
      },
      settings: {
        ...defaultSettingsState(),
        ...parsed.settings,
      },
      completedMissions: Array.isArray(parsed.completedMissions) ? [...parsed.completedMissions] : [],
      recoveredParts: Array.isArray(parsed.recoveredParts) ? [...parsed.recoveredParts] : [],
      unlockedRifts: Array.isArray(parsed.unlockedRifts) ? [...parsed.unlockedRifts] : ["archean"],
      capturedCreatures: Array.isArray(parsed.capturedCreatures) ? [...parsed.capturedCreatures] : [],
    };
  } catch {
    return createDefaultSaveState();
  }
}

export function loadSaveState(storage: StorageLike): SaveState {
  return parseSaveState(storage.getItem(SAVE_KEY));
}

export function persistSaveState(storage: StorageLike, saveState: SaveState): SaveState {
  storage.setItem(SAVE_KEY, serializeSaveState(saveState));
  return saveState;
}

export function resetSaveState(storage: StorageLike): SaveState {
  storage.removeItem?.(SAVE_KEY);
  const fresh = createDefaultSaveState();
  storage.setItem(SAVE_KEY, serializeSaveState(fresh));
  return fresh;
}
