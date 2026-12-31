import type { AppConfig } from "../config/index.js";
import { listEventsBetween, upsertCalendarEvent } from "../database/productivity-repo.js";
import { getLogger } from "../utils/logger.js";

function parseIcsDate(value: string): string | undefined {
  const compact = value.trim();
  const match = compact.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?/);
  if (!match) return undefined;
  const iso = `${match[1]}-${match[2]}-${match[3]}T${match[4] ?? "09"}:${match[5] ?? "00"}:${match[6] ?? "00"}${compact.endsWith("Z") ? "Z" : ""}`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function parseIcsEvents(ics: string): Array<{ id: string; title: string; startsAt: string; endsAt: string | null; location: string | null }> {
  const blocks = ics.split("BEGIN:VEVENT").slice(1);
  const events: Array<{ id: string; title: string; startsAt: string; endsAt: string | null; location: string | null }> = [];
  for (const block of blocks) {
    const uid = block.match(/UID:(.+)/)?.[1]?.trim() ?? `ics-${String(events.length)}`;
    const title = block.match(/SUMMARY:(.+)/)?.[1]?.trim() ?? "Untitled event";
    const startRaw = block.match(/DTSTART[^:]*:(.+)/)?.[1];
    const endRaw = block.match(/DTEND[^:]*:(.+)/)?.[1];
    const location = block.match(/LOCATION:(.+)/)?.[1]?.trim() ?? null;
    const startsAt = startRaw ? parseIcsDate(startRaw) : undefined;
    if (!startsAt) continue;
    events.push({
      id: `ics:${uid}`,
      title,
      startsAt,
      endsAt: endRaw ? parseIcsDate(endRaw) ?? null : null,
      location
    });
  }
  return events;
}

export async function syncGoogleCalendarIcs(config: AppConfig): Promise<number> {
  if (!config.calendar.icsUrl) {
    return 0;
  }
  const response = await fetch(config.calendar.icsUrl);
  if (!response.ok) {
    throw new Error(`Google Calendar ICS fetch failed: ${response.status}`);
  }
  const ics = await response.text();
  const events = parseIcsEvents(ics);
  const start = new Date();
  start.setDate(start.getDate() - 1);
  const end = new Date();
  end.setDate(end.getDate() + 30);
  for (const event of events) {
    if (event.startsAt < start.toISOString() || event.startsAt > end.toISOString()) continue;
    upsertCalendarEvent({
      id: event.id,
      title: event.title,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      source: "google_ics",
      location: event.location,
      notes: null,
      relatedId: null
    });
  }
  getLogger().info({ count: events.length }, "Synced Google Calendar ICS feed");
  return events.length;
}

export function upcomingInterviewEvents() {
  const start = new Date().toISOString();
  const end = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  return listEventsBetween(start, end);
}
