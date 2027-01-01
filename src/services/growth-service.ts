import type { AppConfig } from "../config/index.js";
import {
  getGrowthDay,
  getGrowthSettings,
  listAssignedQuestionIds,
  listGrowthDays,
  saveGrowthSettings,
  upsertGrowthDay,
  type GrowthDayRecord,
  type GrowthSettingsRecord
} from "../database/growth-repo.js";
import {
  DSA_QUESTIONS,
  SYSTEM_DESIGN_QUESTIONS,
  getGrowthQuestion,
  isGrowthDifficulty,
  isGrowthTrack,
  questionsFor,
  type GrowthDifficulty,
  type GrowthQuestion,
  type GrowthTrack
} from "../growth/questions.js";
import { addDays } from "./briefing-time.js";
import { withTransaction } from "../database/db.js";

export interface GrowthTrackView {
  track: GrowthTrack;
  status: "pending" | "done";
  difficulty: GrowthDifficulty;
  notes: string;
  completedAt: string | null;
  question: GrowthQuestion;
}

export interface GrowthHistoryItem {
  dayKey: string;
  dsaTitle: string;
  systemDesignTitle: string;
  dsaDone: boolean;
  systemDesignDone: boolean;
  complete: boolean;
}

export interface GrowthSnapshot {
  dayKey: string;
  timezone: string;
  settings: GrowthSettingsRecord;
  today: {
    dsa: GrowthTrackView;
    systemDesign: GrowthTrackView;
    complete: boolean;
  };
  streak: number;
  longestStreak: number;
  completedDays: number;
  progress: {
    dsaDone: number;
    dsaTotal: number;
    systemDesignDone: number;
    systemDesignTotal: number;
  };
  history: GrowthHistoryItem[];
}

function todayKey(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(now);
}

function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pickQuestion(
  track: GrowthTrack,
  difficulty: GrowthDifficulty,
  dayKey: string,
  assignedIds: Set<string>,
  keepId?: string
): GrowthQuestion {
  const bank = questionsFor(track, difficulty);
  if (bank.length === 0) {
    throw new Error(`No ${track} questions for ${difficulty}.`);
  }
  if (keepId) {
    const existing = bank.find((question) => question.id === keepId);
    if (existing) {
      return existing;
    }
  }
  const unused = bank.filter((question) => !assignedIds.has(question.id));
  const pool = unused.length > 0 ? unused : bank;
  const index = hashSeed(`${dayKey}:${track}:${difficulty}`) % pool.length;
  const picked = pool[index];
  if (!picked) {
    throw new Error("Could not pick a Growth question.");
  }
  return picked;
}

function assignedIds(track: GrowthTrack): Set<string> {
  return new Set(listAssignedQuestionIds(track));
}

function questionOrFallback(id: string, track: GrowthTrack, difficulty: GrowthDifficulty, dayKey: string): GrowthQuestion {
  return getGrowthQuestion(id) ?? pickQuestion(track, difficulty, dayKey, assignedIds(track));
}

function ensureToday(timeZone: string): GrowthDayRecord {
  const dayKey = todayKey(timeZone);
  const settings = getGrowthSettings();
  const existing = getGrowthDay(dayKey);
  const usedDsa = assignedIds("dsa");
  const usedSd = assignedIds("system_design");

  if (!existing) {
    const dsa = pickQuestion("dsa", settings.dsaDifficulty, dayKey, usedDsa);
    const systemDesign = pickQuestion("system_design", settings.systemDesignDifficulty, dayKey, usedSd);
    return upsertGrowthDay({
      dayKey,
      dsaQuestionId: dsa.id,
      dsaDifficulty: settings.dsaDifficulty,
      dsaStatus: "pending",
      dsaNotes: null,
      dsaCompletedAt: null,
      systemDesignQuestionId: systemDesign.id,
      systemDesignDifficulty: settings.systemDesignDifficulty,
      systemDesignStatus: "pending",
      systemDesignNotes: null,
      systemDesignCompletedAt: null
    });
  }

  let next = existing;
  if (existing.dsaStatus === "pending" && existing.dsaDifficulty !== settings.dsaDifficulty) {
    const dsa = pickQuestion("dsa", settings.dsaDifficulty, dayKey, usedDsa);
    next = { ...next, dsaQuestionId: dsa.id, dsaDifficulty: settings.dsaDifficulty };
  } else if (existing.dsaStatus === "pending" && !getGrowthQuestion(existing.dsaQuestionId)) {
    const dsa = pickQuestion("dsa", settings.dsaDifficulty, dayKey, usedDsa);
    next = { ...next, dsaQuestionId: dsa.id, dsaDifficulty: settings.dsaDifficulty };
  }

  if (existing.systemDesignStatus === "pending" && existing.systemDesignDifficulty !== settings.systemDesignDifficulty) {
    const systemDesign = pickQuestion("system_design", settings.systemDesignDifficulty, dayKey, usedSd);
    next = { ...next, systemDesignQuestionId: systemDesign.id, systemDesignDifficulty: settings.systemDesignDifficulty };
  } else if (existing.systemDesignStatus === "pending" && !getGrowthQuestion(existing.systemDesignQuestionId)) {
    const systemDesign = pickQuestion("system_design", settings.systemDesignDifficulty, dayKey, usedSd);
    next = { ...next, systemDesignQuestionId: systemDesign.id, systemDesignDifficulty: settings.systemDesignDifficulty };
  }

  if (
    next.dsaQuestionId !== existing.dsaQuestionId ||
    next.systemDesignQuestionId !== existing.systemDesignQuestionId ||
    next.dsaDifficulty !== existing.dsaDifficulty ||
    next.systemDesignDifficulty !== existing.systemDesignDifficulty
  ) {
    return upsertGrowthDay(next);
  }
  return existing;
}

function dayComplete(day: GrowthDayRecord): boolean {
  return day.dsaStatus === "done" && day.systemDesignStatus === "done";
}

function completedDayKeys(days: GrowthDayRecord[]): Set<string> {
  return new Set(days.filter(dayComplete).map((day) => day.dayKey));
}

export function currentGrowthStreak(days: GrowthDayRecord[], today: string): number {
  const done = completedDayKeys(days);
  let cursor = done.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (done.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function longestGrowthStreak(days: GrowthDayRecord[]): number {
  const keys = [...completedDayKeys(days)].sort();
  let longest = 0;
  let current = 0;
  let previous: string | null = null;
  for (const key of keys) {
    current = previous && addDays(previous, 1) === key ? current + 1 : 1;
    longest = Math.max(longest, current);
    previous = key;
  }
  return longest;
}

function trackView(day: GrowthDayRecord, track: GrowthTrack): GrowthTrackView {
  if (track === "dsa") {
    return {
      track,
      status: day.dsaStatus,
      difficulty: day.dsaDifficulty,
      notes: day.dsaNotes ?? "",
      completedAt: day.dsaCompletedAt,
      question: questionOrFallback(day.dsaQuestionId, "dsa", day.dsaDifficulty, day.dayKey)
    };
  }
  return {
    track,
    status: day.systemDesignStatus,
    difficulty: day.systemDesignDifficulty,
    notes: day.systemDesignNotes ?? "",
    completedAt: day.systemDesignCompletedAt,
    question: questionOrFallback(day.systemDesignQuestionId, "system_design", day.systemDesignDifficulty, day.dayKey)
  };
}

export function getGrowthSnapshot(config: AppConfig): GrowthSnapshot {
  const day = ensureToday(config.timezone);
  const days = listGrowthDays(400);
  const history = days.slice(0, 14).map((item) => ({
    dayKey: item.dayKey,
    dsaTitle: getGrowthQuestion(item.dsaQuestionId)?.title ?? item.dsaQuestionId,
    systemDesignTitle: getGrowthQuestion(item.systemDesignQuestionId)?.title ?? item.systemDesignQuestionId,
    dsaDone: item.dsaStatus === "done",
    systemDesignDone: item.systemDesignStatus === "done",
    complete: dayComplete(item)
  }));
  const dsaDone = new Set(days.filter((item) => item.dsaStatus === "done").map((item) => item.dsaQuestionId)).size;
  const systemDesignDone = new Set(days.filter((item) => item.systemDesignStatus === "done").map((item) => item.systemDesignQuestionId)).size;
  return {
    dayKey: day.dayKey,
    timezone: config.timezone,
    settings: getGrowthSettings(),
    today: {
      dsa: trackView(day, "dsa"),
      systemDesign: trackView(day, "system_design"),
      complete: dayComplete(day)
    },
    streak: currentGrowthStreak(days, day.dayKey),
    longestStreak: longestGrowthStreak(days),
    completedDays: days.filter(dayComplete).length,
    progress: {
      dsaDone,
      dsaTotal: DSA_QUESTIONS.length,
      systemDesignDone,
      systemDesignTotal: SYSTEM_DESIGN_QUESTIONS.length
    },
    history
  };
}

export function updateGrowthSettings(
  config: AppConfig,
  input: { dsaDifficulty?: string; systemDesignDifficulty?: string }
): GrowthSnapshot {
  const patch: { dsaDifficulty?: GrowthDifficulty; systemDesignDifficulty?: GrowthDifficulty } = {};
  if (input.dsaDifficulty !== undefined) {
    if (!isGrowthDifficulty(input.dsaDifficulty)) {
      throw new Error("DSA difficulty must be easy, medium, or hard.");
    }
    patch.dsaDifficulty = input.dsaDifficulty;
  }
  if (input.systemDesignDifficulty !== undefined) {
    if (!isGrowthDifficulty(input.systemDesignDifficulty)) {
      throw new Error("System design difficulty must be easy, medium, or hard.");
    }
    patch.systemDesignDifficulty = input.systemDesignDifficulty;
  }
  saveGrowthSettings(patch);
  return getGrowthSnapshot(config);
}

export function completeGrowthTrack(config: AppConfig, track: string, notes?: string): GrowthSnapshot {
  if (!isGrowthTrack(track)) {
    throw new Error("Track must be dsa or system_design.");
  }
  withTransaction(() => {
    const day = ensureToday(config.timezone);
    const stamp = new Date().toISOString();
    const nextNotes = notes === undefined ? undefined : notes.trim().slice(0, 4000);
    if (track === "dsa") {
      upsertGrowthDay({
        ...day,
        dsaStatus: "done",
        dsaNotes: nextNotes === undefined ? day.dsaNotes : nextNotes || null,
        dsaCompletedAt: day.dsaCompletedAt ?? stamp
      });
    } else {
      upsertGrowthDay({
        ...day,
        systemDesignStatus: "done",
        systemDesignNotes: nextNotes === undefined ? day.systemDesignNotes : nextNotes || null,
        systemDesignCompletedAt: day.systemDesignCompletedAt ?? stamp
      });
    }
  });
  return getGrowthSnapshot(config);
}

export function saveGrowthNotes(config: AppConfig, track: string, notes: string): GrowthSnapshot {
  if (!isGrowthTrack(track)) {
    throw new Error("Track must be dsa or system_design.");
  }
  const day = ensureToday(config.timezone);
  const nextNotes = notes.trim().slice(0, 4000) || null;
  if (track === "dsa") {
    upsertGrowthDay({ ...day, dsaNotes: nextNotes });
  } else {
    upsertGrowthDay({ ...day, systemDesignNotes: nextNotes });
  }
  return getGrowthSnapshot(config);
}
