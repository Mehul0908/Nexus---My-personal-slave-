import { getKv, setKv } from "../database/repositories.js";
import { parseClock } from "./briefing-time.js";
import { ValidationError } from "../utils/errors.js";

export interface BriefingSettings {
  morningTime: string;
  eveningTime: string;
  eveningEnabled: boolean;
  notifyMorning: boolean;
  timezone: string;
}

const DEFAULTS = {
  morningTime: "08:00",
  eveningTime: "20:00",
  eveningEnabled: true,
  notifyMorning: true
};

export function getBriefingSettings(timezone: string): BriefingSettings {
  return {
    morningTime: getKv("briefing.morningTime") ?? DEFAULTS.morningTime,
    eveningTime: getKv("briefing.eveningTime") ?? DEFAULTS.eveningTime,
    eveningEnabled: (getKv("briefing.eveningEnabled") ?? "true") === "true",
    notifyMorning: (getKv("briefing.notifyMorning") ?? "true") === "true",
    timezone
  };
}

export function saveBriefingSettings(
  timezone: string,
  input: {
    morningTime?: string;
    eveningTime?: string;
    eveningEnabled?: boolean;
    notifyMorning?: boolean;
  }
): BriefingSettings {
  if (input.morningTime !== undefined) {
    if (!parseClock(input.morningTime)) {
      throw new ValidationError("morningTime must be HH:MM in 24-hour time.");
    }
    setKv("briefing.morningTime", input.morningTime.padStart(5, "0"));
  }
  if (input.eveningTime !== undefined) {
    if (!parseClock(input.eveningTime)) {
      throw new ValidationError("eveningTime must be HH:MM in 24-hour time.");
    }
    setKv("briefing.eveningTime", input.eveningTime.padStart(5, "0"));
  }
  if (input.eveningEnabled !== undefined) {
    setKv("briefing.eveningEnabled", input.eveningEnabled ? "true" : "false");
  }
  if (input.notifyMorning !== undefined) {
    setKv("briefing.notifyMorning", input.notifyMorning ? "true" : "false");
  }
  return getBriefingSettings(timezone);
}
