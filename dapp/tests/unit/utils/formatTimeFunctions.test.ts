import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatTime,
  formatDate,
  formatDateTime,
  calculateDateDifference,
  formatUtcDate,
} from "../../../src/utils/formatTimeFunctions";

describe("date display", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Local dates keep assertions independent of the developer's timezone.
    vi.setSystemTime(new Date(2026, 5, 15, 12));
  });
  afterEach(() => vi.useRealTimers());

  it("uses Today only for the same local day, month and year", () => {
    const today = new Date(2026, 5, 15, 8, 30);
    expect(formatTime(today.toISOString())).toBe(
      `Today, ${today.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`,
    );
    for (const date of [
      new Date(2026, 5, 14, 12),
      new Date(2026, 4, 15, 12),
      new Date(2025, 5, 15, 12),
    ]) {
      expect(formatTime(date.toISOString())).toBe(
        date.toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        }),
      );
    }
  });

  it("formats the local date and time in en-GB order", () => {
    const date = new Date(2026, 0, 1, 9, 5).toISOString();
    expect(formatDate(date)).toBe("1 Jan 2026");
    expect(formatDateTime(date)).toBe("1 Jan 2026, 09:05");
  });

  it("uses UTC for ledger timestamps, including zero-padded times", () => {
    expect(formatUtcDate(Date.parse("2026-01-01T09:05:00Z") / 1000)).toBe(
      "1 Jan 2026, 09:05",
    );
    expect(formatUtcDate(Date.parse("2026-12-31T23:59:00Z") / 1000)).toBe(
      "31 Dec 2026, 23:59",
    );
  });
});

describe("voting deadline", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it.each([
    [-1, null],
    [0, null],
    [1, "1 day"],
    [43_200, "1 day"],
    [86_400, "1 day"],
    [86_401, "2 days"],
    [432_000, "5 days"],
  ] as const)(
    "formats a deadline %i seconds from now as %s",
    (offset, expected) => {
      expect(calculateDateDifference(Date.now() / 1000 + offset)).toBe(
        expected,
      );
    },
  );
});
