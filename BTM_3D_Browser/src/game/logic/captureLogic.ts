import type { CreatureDefinition, SaveState } from "../types";

export interface CaptureResult {
  success: boolean;
  reason: "captured" | "too_large" | "out_of_range" | "no_target";
  aggroTriggered: boolean;
}

export const CAPTURE_RANGE = 14;

export function resolveCaptureAttempt(
  saveState: SaveState,
  creature: CreatureDefinition | undefined,
  distance: number,
): CaptureResult {
  if (!creature) {
    return {
      success: false,
      reason: "no_target",
      aggroTriggered: false,
    };
  }

  if (distance > CAPTURE_RANGE) {
    return {
      success: false,
      reason: "out_of_range",
      aggroTriggered: false,
    };
  }

  if (saveState.upgrades.capturePower < creature.captureRequirement) {
    return {
      success: false,
      reason: "too_large",
      aggroTriggered: creature.aggressionProfile === "predatory" || creature.aggressionProfile === "territorial",
    };
  }

  return {
    success: true,
    reason: "captured",
    aggroTriggered: false,
  };
}
