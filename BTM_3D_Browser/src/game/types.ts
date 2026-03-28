export type EraId = "archean" | "cambrian";
export type LocationId = "lab_intro" | "hub" | EraId | "epilogue";
export type EnvironmentPreset =
  | "lab_interior"
  | "present_hub"
  | "archean_volcanic"
  | "cambrian_undersea";
export type MissionObjectiveType =
  | "retrieve_part"
  | "capture_targets"
  | "escape_sequence"
  | "auto_return";
export type HazardType = "tar_pit" | "lava_wave" | "oxygen_drain" | "temporal_static";
export type AggressionProfile = "timid" | "skittish" | "curious" | "territorial" | "predatory";
export type LocomotionProfile = "scurry" | "amble" | "swim" | "charge" | "flutter";
export type UpgradeKey =
  | "capturePower"
  | "movement"
  | "dodge"
  | "oxygen"
  | "hazardResistance";

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface HazardDefinition {
  id: string;
  type: HazardType;
  label: string;
  position: Vec3Like;
  radius: number;
  strength: number;
}

export interface MissionObjective {
  id: string;
  type: MissionObjectiveType;
  label: string;
  description: string;
  requiredCount?: number;
  countdownSeconds?: number;
  targetId?: string;
  optional?: boolean;
}

export interface UnlockRequirement {
  requiredMissions?: string[];
  requiredCaptures?: number;
}

export interface EraManifest {
  id: EraId;
  displayTitle: string;
  summary: string;
  environmentPreset: EnvironmentPreset;
  unlockRequirement: UnlockRequirement;
  spawnPoints: {
    player: Vec3Like;
    objective: Vec3Like;
    returnPortal: Vec3Like;
  };
  hazards: HazardDefinition[];
  objectives: MissionObjective[];
  completionReturnTarget: "hub";
  hubCorruptionDelta: number;
}

export interface CreatureSpawnRule {
  location: LocationId;
  position: Vec3Like;
  count: number;
  patrolRadius: number;
  minHubStage?: number;
  maxHubStage?: number;
}

export interface CreatureDefinition {
  id: string;
  displayName: string;
  era: string;
  sizeTier: number;
  aggressionProfile: AggressionProfile;
  locomotionProfile: LocomotionProfile;
  captureRequirement: number;
  rewardValue: number;
  speed: number;
  color: string;
  spawnRules: CreatureSpawnRule[];
}

export interface UpgradeState {
  capturePower: number;
  movement: number;
  dodge: number;
  oxygen: number;
  hazardResistance: number;
}

export interface SettingsState {
  desktopPromptDismissed: boolean;
  masterVolume: number;
}

export interface SaveState {
  version: number;
  currentLocation: LocationId;
  completedMissions: string[];
  recoveredParts: string[];
  unlockedRifts: EraId[];
  capturedCreatures: string[];
  hubCorruptionStage: number;
  researchPoints: number;
  hubCreaturesCaptured: number;
  hasBubbleGun: boolean;
  introCompleted: boolean;
  endingUnlocked: boolean;
  upgrades: UpgradeState;
  settings: SettingsState;
}
