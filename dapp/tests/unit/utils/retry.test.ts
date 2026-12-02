import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { retryAsync } from "../../../src/utils/retry";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("tries again after 250, 500 and 1000 ms", async () => {
  const fn = vi
    .fn()
    .mockRejectedValueOnce(new Error("1"))
    .mockRejectedValueOnce(new Error("2"))
    .mockRejectedValueOnce(new Error("3"))
    .mockResolvedValue("ok");
  const result = retryAsync(fn);
  for (const [tries, delay] of [250, 500, 1000].entries()) {
    expect(fn).toHaveBeenCalledTimes(tries + 1);
    await vi.advanceTimersByTimeAsync(delay - 1);
    expect(fn).toHaveBeenCalledTimes(tries + 1);
    await vi.advanceTimersByTimeAsync(1);
  }
  await expect(result).resolves.toBe("ok");
});

it("gives up with the last error", async () => {
  const fn = vi
    .fn()
    .mockRejectedValueOnce(new Error("first"))
    .mockRejectedValueOnce(new Error("last"));
  const result = expect(retryAsync(fn, 1)).rejects.toThrow("last");
  await vi.runAllTimersAsync();
  await result;
  expect(fn).toHaveBeenCalledTimes(2);
});
