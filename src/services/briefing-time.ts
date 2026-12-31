export function zonedDateKey(timeZone: string, date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function zonedHourMinute(timeZone: string, date = new Date()): { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  return { hour: hour === 24 ? 0 : hour, minute };
}

export function parseClock(value: string): { hour: number; minute: number } | undefined {
  const match = value.trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (!match?.[1] || !match[2]) return undefined;
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

export function clockReached(now: { hour: number; minute: number }, target: { hour: number; minute: number }): boolean {
  return now.hour > target.hour || (now.hour === target.hour && now.minute >= target.minute);
}

export function startOfZonedDayIso(timeZone: string, date = new Date()): string {
  const key = zonedDateKey(timeZone, date);
  return zonedLocalToUtcIso(key, "00:00", timeZone);
}

export function zonedLocalToUtcIso(dayKey: string, clock: string, timeZone: string): string {
  const guess = new Date(`${dayKey}T${clock}:00.000Z`);
  const shown = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(guess);
  const shownDay = `${shown.find((part) => part.type === "year")?.value}-${shown.find((part) => part.type === "month")?.value}-${shown.find((part) => part.type === "day")?.value}`;
  const rawHour = Number(shown.find((part) => part.type === "hour")?.value ?? "0");
  const shownHour = rawHour === 24 ? 0 : rawHour;
  const shownMinute = Number(shown.find((part) => part.type === "minute")?.value ?? "0");
  const wanted = parseClock(clock) ?? { hour: 0, minute: 0 };
  const shownMinutes = (shownDay === dayKey ? 0 : shownDay > dayKey ? 24 * 60 : -24 * 60) + shownHour * 60 + shownMinute;
  const wantedMinutes = wanted.hour * 60 + wanted.minute;
  return new Date(guess.getTime() + (wantedMinutes - shownMinutes) * 60_000).toISOString();
}

export function addDays(dayKey: string, days: number): string {
  const date = new Date(`${dayKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
