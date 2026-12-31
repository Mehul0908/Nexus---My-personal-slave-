import { describe, expect, it } from "vitest";
import { extractDeadline, looksLikeInterviewOrDeadline } from "../src/services/dates.js";
import { parseIcsEvents } from "../src/services/calendar.js";
import { scoreAgainstProfile } from "../src/modules/jobs/matcher.js";

describe("productivity and jobs", () => {
  it("extracts interview dates and detects alerts", () => {
    expect(looksLikeInterviewOrDeadline("Interview scheduled for 2026-01-05")).toBe(true);
    expect(extractDeadline("Interview on 2026-01-05 15:30")).toContain("2026-01-05");
  });

  it("parses Google ICS events", () => {
    const events = parseIcsEvents(`BEGIN:VCALENDAR
BEGIN:VEVENT
UID:abc
SUMMARY:Interview
DTSTART:20260105T100000Z
DTEND:20260105T110000Z
END:VEVENT
END:VCALENDAR`);
    expect(events[0]?.title).toBe("Interview");
    expect(events[0]?.startsAt).toContain("2026-01-05");
  });

  it("scores jobs against profile skills", () => {
    const scored = scoreAgainstProfile(
      {
        id: "1",
        title: "JavaScript Developer",
        company: "Acme",
        url: "",
        description: "Need TypeScript and Node.js"
      },
      {
        fullName: "Test",
        email: "t@example.com",
        phone: "",
        skills: ["javascript", "typescript", "python"],
        resumeText: "Built Node.js APIs"
      }
    );
    expect(scored.score).toBeGreaterThan(50);
  });
});
