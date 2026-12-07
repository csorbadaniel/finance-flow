import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.useRealTimers());

it("uses local calendar dates for optional sample records", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 3, 23, 30));
  vi.resetModules();
  const { demoTransactions } = await import("./sampleRecords");
  expect(demoTransactions.find((transaction) => transaction.id === "txn-00001")?.date).toBe("2026-12-01");
});