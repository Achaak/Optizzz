import { describe, expect, it } from "vitest";
import {
  formatDateTime,
  formatCountdown,
  formatDuration,
  formatEndTime,
  formatEndTimeShort,
  formatGameDuration,
  formatPastTime,
  formatPastTimeShort,
  fromParisParts,
} from "./time-format";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe("formatDuration", () => {
  it("shows minutes under an hour, rounded up", () => {
    expect(formatDuration(12 * MINUTE)).toBe("12 min");
    expect(formatDuration(11 * MINUTE + 1 * SECOND)).toBe("12 min");
  });

  it("shows hours and two-digit minutes under a day", () => {
    expect(formatDuration(3 * HOUR + 12 * MINUTE)).toBe("3 h 12");
    expect(formatDuration(1 * HOUR + 5 * MINUTE)).toBe("1 h 05");
    expect(formatDuration(1 * HOUR)).toBe("1 h 00");
  });

  it("shows days and hours, rounded up to the hour, from a day on", () => {
    expect(formatDuration(2 * DAY + 4 * HOUR)).toBe("2 j 4 h");
    expect(formatDuration(2 * DAY + 3 * HOUR + 10 * MINUTE)).toBe("2 j 4 h");
    expect(formatDuration(23 * HOUR + 59 * MINUTE + 30 * SECOND)).toBe("1 j 0 h");
  });

  it("caps at thirty days", () => {
    expect(formatDuration(30 * DAY)).toBe("30 j 0 h");
    expect(formatDuration(30 * DAY + 1 * HOUR)).toBe("plus de 30 j");
    expect(formatDuration(400 * DAY)).toBe("plus de 30 j");
  });
});

describe("formatCountdown", () => {
  it("counts the seconds under an hour, rounded up", () => {
    expect(formatCountdown(47 * MINUTE + 5 * SECOND)).toBe("47 min 05 s");
    expect(formatCountdown(4 * MINUTE + 200)).toBe("4 min 01 s");
    expect(formatCountdown(59 * MINUTE + 59 * SECOND)).toBe("59 min 59 s");
    expect(formatCountdown(12 * SECOND)).toBe("12 s");
    expect(formatCountdown(0)).toBe("0 s");
    expect(formatCountdown(-5 * SECOND)).toBe("0 s");
  });

  it("falls back to hours and days beyond an hour", () => {
    expect(formatCountdown(1 * HOUR)).toBe("1 h 00");
    expect(formatCountdown(3 * HOUR + 12 * MINUTE)).toBe("3 h 12");
    expect(formatCountdown(2 * DAY + 4 * HOUR)).toBe("2 j 4 h");
  });
});

describe("formatEndTime", () => {
  // Wednesday 7 October 2026, local time.
  const now = new Date(2026, 9, 7, 13, 0);

  it("says « aujourd'hui » for today", () => {
    expect(formatEndTime(new Date(2026, 9, 7, 14, 23), now)).toBe("aujourd'hui 14 h 23");
    expect(formatEndTime(new Date(2026, 9, 7, 13, 5), now)).toBe("aujourd'hui 13 h 05");
  });

  it("says « demain » for tomorrow, even across a month", () => {
    expect(formatEndTime(new Date(2026, 9, 8, 2, 10), now)).toBe("demain 2 h 10");
    expect(formatEndTime(new Date(2026, 10, 1, 9, 0), new Date(2026, 9, 31, 23, 0))).toBe("demain 9 h 00");
  });

  it("names the weekday within the week, then the date", () => {
    expect(formatEndTime(new Date(2026, 9, 9, 9, 5), now)).toBe("ven. 9 h 05");
    expect(formatEndTime(new Date(2026, 9, 13, 18, 40), now)).toBe("mar. 18 h 40");
    expect(formatEndTime(new Date(2026, 9, 14, 18, 40), now)).toBe("14/10 18 h 40");
  });
});

describe("formatEndTimeShort", () => {
  const now = new Date(2026, 9, 7, 13, 0);

  it("drops « aujourd'hui » only", () => {
    expect(formatEndTimeShort(new Date(2026, 9, 7, 14, 23), now)).toBe("14 h 23");
    expect(formatEndTimeShort(new Date(2026, 9, 8, 2, 10), now)).toBe("demain 2 h 10");
  });
});

describe("Paris time", () => {
  it("shows the game's time, whatever the computer's time zone", () => {
    // 22:30 UTC on 7 October is 0:30 on 8 October in Paris (summer time).
    const end = new Date(Date.UTC(2026, 9, 7, 22, 30));
    expect(formatEndTime(end, new Date(Date.UTC(2026, 9, 7, 20, 0)))).toBe("demain 0 h 30");
    expect(formatDateTime(new Date(Date.UTC(2026, 0, 14, 23, 0)))).toBe("15/01 à 0 h 00");
  });

  it("finds the instant of a Paris date and time, summer and winter", () => {
    expect(fromParisParts({ year: 2026, month: 10, day: 9, hours: 11, minutes: 30 })).toEqual(
      new Date(Date.UTC(2026, 9, 9, 9, 30)),
    );
    expect(fromParisParts({ year: 2026, month: 12, day: 1, hours: 11, minutes: 30 })).toEqual(
      new Date(Date.UTC(2026, 11, 1, 10, 30)),
    );
  });
});

describe("formatPastTimeShort", () => {
  const now = new Date(2026, 9, 8, 13, 0);
  it("says when, in a word where space is short", () => {
    expect(formatPastTimeShort(new Date(2026, 9, 8, 9, 5), now)).toBe("9 h 05");
    expect(formatPastTimeShort(new Date(2026, 9, 7, 23, 51), now)).toBe("hier");
    expect(formatPastTimeShort(new Date(2026, 9, 5, 12, 51), now)).toBe("05/10");
  });
});

describe("formatPastTime", () => {
  const now = new Date(2026, 9, 8, 13, 0);
  it("says when something was read", () => {
    expect(formatPastTime(new Date(2026, 9, 8, 12, 51), now)).toBe("aujourd'hui 12 h 51");
    expect(formatPastTime(new Date(2026, 9, 7, 12, 51), now)).toBe("hier 12 h 51");
    expect(formatPastTime(new Date(2026, 9, 5, 12, 51), now)).toBe("05/10 12 h 51");
  });
});

describe("formatGameDuration", () => {
  it("writes a time left as the game does", () => {
    expect(formatGameDuration((47 * 60 + 21) * 1000)).toBe("47m 21s");
    expect(formatGameDuration((26 * 3600 + 3 * 60 + 4) * 1000)).toBe("1J 2H 3m 4s");
    expect(formatGameDuration(3_600_000)).toBe("1H 0m 0s");
    expect(formatGameDuration(0)).toBe("0s");
  });
});
