import { afterEach, describe, expect, it, vi } from "vitest";
import { getErrorMessage } from "./errors";
import { REQUEST_DEADLINE_MS, RequestDeadlineError, withRequestDeadline } from "./requests";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("request deadlines", () => {
  it("returns a timely result and clears its timer", async () => {
    vi.useFakeTimers();
    const result = withRequestDeadline(Promise.resolve("done"));
    await expect(result).resolves.toBe("done");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects with a recoverable message when the deadline expires", async () => {
    vi.useFakeTimers();
    const result = withRequestDeadline(new Promise(() => {}));
    const assertion = expect(result).rejects.toThrow("The request took too long");
    await vi.advanceTimersByTimeAsync(REQUEST_DEADLINE_MS);
    await assertion;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("preserves a specific recovery message", async () => {
    vi.useFakeTimers();
    const result = withRequestDeadline(new Promise(() => {}), { message: "Check the backup list before trying again." });
    const assertion = expect(result).rejects.toBeInstanceOf(RequestDeadlineError);
    await vi.advanceTimersByTimeAsync(REQUEST_DEADLINE_MS);
    await assertion;
    await expect(result).rejects.toThrow("Check the backup list before trying again.");
  });

  it("supports transport cancellation without a mailbox error", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const result = withRequestDeadline(new Promise(() => {}), { signal: controller.signal });
    controller.abort();
    await expect(result).rejects.toMatchObject({ name: "AbortError" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("uses the shared recoverable error boundary", () => {
    expect(getErrorMessage(new RequestDeadlineError("Try again."))).toBe("Try again.");
  });
});
