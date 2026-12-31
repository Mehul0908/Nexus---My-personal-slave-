const MONTHS: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
  may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8,
  september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11
};

export function extractDeadline(text: string, now = new Date()): string | undefined {
  const iso = text.match(/\b(20\d{2}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?\b/);
  if (iso?.[1]) {
    const value = iso[2] ? `${iso[1]}T${iso[2]}:00` : `${iso[1]}T09:00:00`;
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }

  const named = text.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s*(20\d{2})?\b/i
  );
  if (named?.[1] && named[2]) {
    const day = Number(named[1]);
    const month = MONTHS[named[2].toLowerCase()];
    const year = named[3] ? Number(named[3]) : now.getFullYear();
    if (month !== undefined) {
      const date = new Date(year, month, day, 9, 0, 0);
      if (!Number.isNaN(date.getTime())) return date.toISOString();
    }
  }

  if (/\btomorrow\b/i.test(text)) {
    const date = new Date(now);
    date.setDate(date.getDate() + 1);
    date.setHours(9, 0, 0, 0);
    return date.toISOString();
  }

  return undefined;
}

export function looksLikeInterviewOrDeadline(text: string): boolean {
  return /(interview|deadline|due date|apply by|last date|schedule|assessment|coding test)/i.test(text);
}
