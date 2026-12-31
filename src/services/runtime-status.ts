import { getKv, setKv } from "../database/repositories.js";
import { safeEmitAutomationEvent } from "./event-service.js";

export type ServiceActivity =
  | "starting"
  | "idle"
  | "checking_mail"
  | "updating_jobs"
  | "paused"
  | "stopping";

export interface RuntimeStatus {
  running: boolean;
  paused: boolean;
  activity: ServiceActivity;
  activityLabel: string;
  detail: string;
  startedAt: string | null;
  lastMailCheckAt: string | null;
  lastMailResult: string | null;
  lastProductivityAt: string | null;
  lastError: string | null;
  nextMailCheckHint: string;
}

const PAUSE_KEY = "service_paused";

const ACTIVITY_LABELS: Record<ServiceActivity, string> = {
  starting: "Service start ho rahi hai",
  idle: "Wait kar rahi hai. Agli automatic mail check ka time aa raha hai",
  checking_mail: "Gmail check ho raha hai",
  updating_jobs: "Jobs, reminders aur calendar update ho rahe hain",
  paused: "Pause hai. Automatic kaam ruk gaya hai",
  stopping: "Service band ho rahi hai"
};

let startedAt: string | null = null;
let activity: ServiceActivity = "starting";
let detail = "";
let lastMailCheckAt: string | null = null;
let lastMailResult: string | null = null;
let lastProductivityAt: string | null = null;
let lastError: string | null = null;
let pollIntervalMinutes = 15;

export function markServiceStarted(intervalMinutes: number): void {
  startedAt = new Date().toISOString();
  pollIntervalMinutes = intervalMinutes;
  lastError = null;
  setActivity(isPaused() ? "paused" : "starting", "Background automation ready ho rahi hai");
  safeEmitAutomationEvent({
    eventType: "system.service.started",
    category: "system",
    title: "Service started",
    description: "Background automation is running.",
    status: "succeeded",
    sourceModule: "runtime-status",
    metadata: { pollIntervalMinutes: intervalMinutes }
  });
}

export function markServiceStopped(): void {
  safeEmitAutomationEvent({
    eventType: "system.service.stopped",
    category: "system",
    title: "Service stopped",
    description: "Background automation stopped.",
    status: "succeeded",
    sourceModule: "runtime-status"
  });
}

export function isPaused(): boolean {
  return getKv(PAUSE_KEY) === "true";
}

export function setPaused(paused: boolean): void {
  const wasPaused = isPaused();
  setKv(PAUSE_KEY, paused ? "true" : "false");
  setActivity(paused ? "paused" : "idle", paused ? "Aapne automatic kaam pause kiya" : "Automatic kaam phir se chalega");
  if (wasPaused === paused) {
    return;
  }
  safeEmitAutomationEvent({
    eventType: paused ? "system.service.paused" : "system.service.resumed",
    category: "system",
    title: paused ? "Service paused" : "Service resumed",
    description: paused ? "Automatic work is paused." : "Automatic work resumed.",
    status: "succeeded",
    sourceModule: "runtime-status"
  });
}

export function setActivity(next: ServiceActivity, nextDetail = ""): void {
  activity = next;
  detail = nextDetail;
}

export function setIdle(): void {
  setActivity(isPaused() ? "paused" : "idle");
}

export function recordMailCheck(resultText: string, errorText?: string): void {
  lastMailCheckAt = new Date().toISOString();
  lastMailResult = resultText;
  if (errorText) {
    lastError = errorText;
  }
}

export function recordProductivityCycle(): void {
  lastProductivityAt = new Date().toISOString();
}

export function recordRuntimeError(message: string): void {
  lastError = message;
}

export function getRuntimeStatus(): RuntimeStatus {
  const paused = isPaused();
  const current = paused && activity !== "checking_mail" && activity !== "updating_jobs" ? "paused" : activity;
  return {
    running: true,
    paused,
    activity: current,
    activityLabel: ACTIVITY_LABELS[current],
    detail,
    startedAt,
    lastMailCheckAt,
    lastMailResult,
    lastProductivityAt,
    lastError,
    nextMailCheckHint: paused
      ? "Pause ke dauraan automatic mail check nahi hoga"
      : `Har ${pollIntervalMinutes} minute me automatic mail check hota hai`
  };
}
