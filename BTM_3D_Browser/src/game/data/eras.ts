import type { EraManifest } from "../types";

export const eraManifests: EraManifest[] = [
  {
    id: "archean",
    displayTitle: "Archean Retrieval Sweep",
    summary: "Learn the terrain, grab the glowing machine shard, and outrun the lava tantrum.",
    environmentPreset: "archean_volcanic",
    unlockRequirement: {},
    spawnPoints: {
      player: { x: 0, y: 1.05, z: 0 },
      objective: { x: 52, y: 1.6, z: 4 },
      returnPortal: { x: -6, y: 0.2, z: 0 },
    },
    hazards: [
      {
        id: "archean-static",
        type: "temporal_static",
        label: "Temporal Static",
        position: { x: 34, y: 0.5, z: -14 },
        radius: 6,
        strength: 0.25,
      },
      {
        id: "archean-lava-wave",
        type: "lava_wave",
        label: "Rising Lava",
        position: { x: 48, y: 0.1, z: 0 },
        radius: 3,
        strength: 1,
      },
    ],
    objectives: [
      {
        id: "archean-piece",
        type: "retrieve_part",
        label: "Recover the Archean machine shard",
        description: "Dr. Chronos swears this red-hot cliff path is the safe route. That feels legally relevant.",
        targetId: "archean-shard",
      },
      {
        id: "archean-escape",
        type: "escape_sequence",
        label: "Outrun the lava panic",
        description: "The recall system is spooling up, but the volcano wants input first.",
        countdownSeconds: 18,
      },
      {
        id: "archean-return",
        type: "auto_return",
        label: "Re-enter the recall beam",
        description: "Leap into the unstable return portal before the canyon becomes soup.",
      },
    ],
    completionReturnTarget: "hub",
    hubCorruptionDelta: 1,
  },
  {
    id: "cambrian",
    displayTitle: "Cambrian Cleanup Dive",
    summary: "Wade into the weird soup, tag some specimens, and yank the next machine shard before oxygen becomes theoretical.",
    environmentPreset: "cambrian_undersea",
    unlockRequirement: {
      requiredMissions: ["archean"],
      requiredCaptures: 3,
    },
    spawnPoints: {
      player: { x: -4, y: 1.2, z: 0 },
      objective: { x: 48, y: 1.7, z: -2 },
      returnPortal: { x: -8, y: 0.2, z: 0 },
    },
    hazards: [
      {
        id: "cambrian-oxygen",
        type: "oxygen_drain",
        label: "Oxygen Debt",
        position: { x: 26, y: 0.8, z: 0 },
        radius: 60,
        strength: 1,
      },
      {
        id: "cambrian-static",
        type: "temporal_static",
        label: "Static Bloom",
        position: { x: 36, y: 1.2, z: 14 },
        radius: 6,
        strength: 0.2,
      },
    ],
    objectives: [
      {
        id: "cambrian-scan",
        type: "capture_targets",
        label: "Optional: bag two manageable Cambrian specimens",
        description: "Scientific rigor, but make it slapstick.",
        requiredCount: 2,
        optional: true,
      },
      {
        id: "cambrian-piece",
        type: "retrieve_part",
        label: "Recover the Cambrian machine shard",
        description: "The shard is wedged near the trench where the very large shrimp is making eye contact.",
        targetId: "cambrian-shard",
      },
      {
        id: "cambrian-return",
        type: "auto_return",
        label: "Recall back to the present",
        description: "The emergency recall will yank you home the moment the shard is secure.",
      },
    ],
    completionReturnTarget: "hub",
    hubCorruptionDelta: 1,
  },
];

export const eraById = new Map(eraManifests.map((era) => [era.id, era]));
