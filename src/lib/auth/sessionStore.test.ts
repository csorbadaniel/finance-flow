import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "@testing-library/react";
import { RequestDeadlineError } from "@/lib/requests";

const getSession = vi.fn();
const unsubscribe = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => getSession(...args),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe } } }),
    },
  },
}));

import { getAuthSnapshot, retryAuthSession, subscribeAuth } from "./sessionStore";
import * as requests from "@/lib/requests";

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("session recovery", () => {
  it("turns a session deadline into a recoverable snapshot error", async () => {
    getSession.mockResolvedValue({ data: { session: null }, error: null });
    vi.spyOn(requests, "withRequestDeadline").mockRejectedValue(new RequestDeadlineError("The account check took too long. Try again."));
    const stop = subscribeAuth(() => {});
    await act(async () => { await Promise.resolve(); });
    expect(getAuthSnapshot()).toMatchObject({ isLoading: false, session: null, error: "The account check took too long. Try again." });
    stop();
  });

  it("retries a failed session check without affecting device data", async () => {
    getSession.mockResolvedValue({ data: { session: null }, error: null });
    vi.spyOn(requests, "withRequestDeadline")
      .mockRejectedValueOnce(new RequestDeadlineError("The account check took too long. Try again."))
      .mockResolvedValueOnce({ data: { session: null }, error: null });
    const stop = subscribeAuth(() => {});
    await act(async () => { await Promise.resolve(); });
    expect(getAuthSnapshot().error).toMatch(/took too long/);
    await act(async () => {
      retryAuthSession();
      await Promise.resolve();
    });
    expect(getAuthSnapshot()).toMatchObject({ isLoading: false, error: null });
    expect(getSession).toHaveBeenCalledTimes(2);
    stop();
  });
});
