import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatDate,
  formatDateTime,
  calculateDateDifference,
  formatUtcDate,
} from "../../../src/utils/formatTimeFunctions";

it("writes dates day first, in the reader's time zone", () => {
  // A local date: the same in every time zone the tests run in.
  const date = new Date(2026, 0, 1, 9, 5).toISOString();
  expect(formatDate(date)).toBe("1 Jan 2026");
  expect(formatDateTime(date)).toBe("1 Jan 2026, 09:05");
});

it("writes ledger times in UTC", () => {
  expect(formatUtcDate(Date.parse("2026-12-31T23:59:00Z") / 1000)).toBe(
    "31 Dec 2026, 23:59",
  );
});

describe("days left in a vote", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it.each([
    [-1, null],
    [0, null],
    [1, "1 day"],
    [86_400, "1 day"],
    [86_401, "2 days"],
    [5 * 86_400, "5 days"],
  ])("%i seconds left: %s", (left, expected) => {
    expect(calculateDateDifference(Date.now() / 1000 + left)).toBe(expected);
  });
});
