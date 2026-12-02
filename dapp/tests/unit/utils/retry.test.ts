import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { retryAsync } from "../../../src/utils/retry";

describe("retryAsync", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("returns an immediate success without scheduling a retry", async () => {
    const fn = vi.fn().mockResolvedValue("ok");
    await expect(retryAsync(fn)).resolves.toBe("ok");
    expect(fn).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("waits 250, 500 and 1000ms between failures, then returns success", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error("first"))
      .mockRejectedValueOnce(new Error("second"))
      .mockRejectedValueOnce(new Error("third"))
      .mockResolvedValue("recovered");
    const promise = retryAsync(fn);
    for (const [attempt, delay] of [250, 500, 1000].entries()) {
      await vi.advanceTimersByTimeAsync(delay - 1);
      expect(fn).toHaveBeenCalledTimes(attempt + 1);
      await vi.advanceTimersByTimeAsync(1);
      expect(fn).toHaveBeenCalledTimes(attempt + 2);
    }
    await expect(promise).resolves.toBe("recovered");
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([0, 2])(
    "stops after %i retries and returns the last error",
    async (retries) => {
      const errors = Array.from(
        { length: retries + 1 },
        (_, i) => new Error(`failure ${i}`),
      );
      const fn = vi.fn();
      for (const error of errors) fn.mockRejectedValueOnce(error);
      // Attach the rejection handler before advancing the clock.
      const rejected = expect(retryAsync(fn, retries, 10)).rejects.toBe(
        errors.at(-1),
      );
      await vi.runAllTimersAsync();
      await rejected;
      expect(fn).toHaveBeenCalledTimes(retries + 1);
      expect(vi.getTimerCount()).toBe(0);
    },
  );
});
