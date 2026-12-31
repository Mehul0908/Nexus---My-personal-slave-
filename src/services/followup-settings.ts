import { getKv, setKv } from "../database/repositories.js";
import { ValidationError } from "../utils/errors.js";
import type { FollowupSettings } from "./followup-detect.js";

const DEFAULTS: FollowupSettings = {
  firstDays: 2,
  secondDays: 4,
  finalDays: 7,
  dayMode: "calendar",
  lookbackDays: 90
};

function readNumber(key: string, fallback: number): number {
  const raw = getKv(key);
  const value = raw == null ? fallback : Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

export function getFollowupSettings(): FollowupSettings {
  const dayMode = getKv("followup.dayMode") === "business" ? "business" : "calendar";
  return {
    firstDays: readNumber("followup.firstDays", DEFAULTS.firstDays),
    secondDays: readNumber("followup.secondDays", DEFAULTS.secondDays),
    finalDays: readNumber("followup.finalDays", DEFAULTS.finalDays),
    dayMode,
    lookbackDays: readNumber("followup.lookbackDays", DEFAULTS.lookbackDays)
  };
}

export function saveFollowupSettings(input: Partial<FollowupSettings>): FollowupSettings {
  const current = getFollowupSettings();
  const next: FollowupSettings = {
    firstDays: input.firstDays ?? current.firstDays,
    secondDays: input.secondDays ?? current.secondDays,
    finalDays: input.finalDays ?? current.finalDays,
    dayMode: input.dayMode ?? current.dayMode,
    lookbackDays: input.lookbackDays ?? current.lookbackDays
  };
  for (const [label, value] of [
    ["firstDays", next.firstDays],
    ["secondDays", next.secondDays],
    ["finalDays", next.finalDays],
    ["lookbackDays", next.lookbackDays]
  ] as const) {
    const max = label === "lookbackDays" ? 180 : 60;
    if (!Number.isInteger(value) || value < 1 || value > max) {
      throw new ValidationError(`${label} must be an integer between 1 and ${max}.`);
    }
  }
  if (next.dayMode !== "calendar" && next.dayMode !== "business") {
    throw new ValidationError("dayMode must be calendar or business.");
  }
  setKv("followup.firstDays", String(next.firstDays));
  setKv("followup.secondDays", String(next.secondDays));
  setKv("followup.finalDays", String(next.finalDays));
  setKv("followup.dayMode", next.dayMode);
  setKv("followup.lookbackDays", String(next.lookbackDays));
  return next;
}
