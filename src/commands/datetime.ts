function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function zonedParts(date: Date, timeZone: string): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "0");
  return { year: read("year"), month: read("month"), day: read("day") };
}

function zonedIso(timeZone: string, year: number, month: number, day: number, hour: number, minute: number): string {
  const guess = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  });
  for (let offsetHours = -14; offsetHours <= 14; offsetHours += 1) {
    const candidate = new Date(guess.getTime() + offsetHours * 60 * 60 * 1000);
    const parts = formatter.formatToParts(candidate);
    const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "0");
    if (
      read("year") === year &&
      read("month") === month &&
      read("day") === day &&
      read("hour") === hour &&
      read("minute") === minute
    ) {
      return candidate.toISOString();
    }
  }
  return new Date(`${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00+05:30`).toISOString();
}

function parseClock(text: string): { hour: number; minute: number } | undefined {
  const match = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i) ?? text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (!match) return undefined;
  if (match[3]) {
    let hour = Number(match[1]);
    const minute = Number(match[2] ?? "0");
    const meridiem = match[3].toLowerCase();
    if (hour === 12) hour = meridiem === "am" ? 0 : 12;
    else if (meridiem === "pm") hour += 12;
    return { hour, minute };
  }
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

export function parseReminderDueAt(text: string, timeZone: string, now = new Date()): string | undefined {
  const lowered = text.toLowerCase();
  const clock = parseClock(lowered) ?? { hour: 9, minute: 0 };
  const today = zonedParts(now, timeZone);
  let year = today.year;
  let month = today.month;
  let day = today.day;

  if (/\btomorrow\b/.test(lowered)) {
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const parts = zonedParts(tomorrow, timeZone);
    year = parts.year;
    month = parts.month;
    day = parts.day;
  } else if (!/\btoday\b/.test(lowered) && !parseClock(lowered)) {
    return undefined;
  }

  const dueAt = zonedIso(timeZone, year, month, day, clock.hour, clock.minute);
  if (!/\btomorrow\b/.test(lowered) && new Date(dueAt).getTime() <= now.getTime() && parseClock(lowered)) {
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const parts = zonedParts(tomorrow, timeZone);
    return zonedIso(timeZone, parts.year, parts.month, parts.day, clock.hour, clock.minute);
  }
  return dueAt;
}

export function parseReminderTitle(text: string): string {
  return text
    .replace(/^(please\s+)?remind me( to)?\s+/i, "")
    .replace(/\b(today|tomorrow)\b/gi, "")
    .replace(/\bat\s+\d{1,2}(?::\d{2})?\s*(am|pm)?\b/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.?!]+$/, "") || "Reminder";
}
