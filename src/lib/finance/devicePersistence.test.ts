import { afterEach, describe, expect, it, vi } from "vitest";
import { exportDeviceRecovery, resetDeviceData } from "./devicePersistence";
import { initialFinanceState } from "./initialState";

afterEach(() => vi.restoreAllMocks());

describe("device recovery and concurrent writes", () => {
  it("keeps a cleared note cleared after reloading its durable command", async () => {
    vi.resetModules();
    const { financeStore } = await import("./store");
    const transaction = financeStore.addTransaction({ type: "expense", amount: 10, categoryId: "cat-food", purseId: "purse-cash", date: "2026-12-03", note: "old note" });
    financeStore.updateTransaction(transaction.id, { note: "" });
    vi.resetModules();
    const reloaded = (await import("./store")).financeStore.getState();
    expect(reloaded.transactions.find((item) => item.id === transaction.id)?.note).toBeUndefined();
  });

  it("exports the exact damaged copy and archives it before explicit reset", async () => {
    const raw = "not json, but potentially recoverable";
    localStorage.setItem("financeflow.state.v1", raw);
    expect(JSON.parse(exportDeviceRecovery()).files["financeflow.state.v1"]).toBe(raw);
    resetDeviceData();
    vi.resetModules();
    const { financeStore } = await import("./store");
    expect(financeStore.getState().transactions).toEqual([]);
    const key = Object.keys(localStorage).find((item) => item.startsWith("financeflow.recovery."));
    expect(key).toBeDefined();
    expect(JSON.parse(localStorage.getItem(key ?? "") ?? "null").files["financeflow.state.v1"]).toBe(raw);
  });

  it("does not reset when the recovery archive cannot be saved", () => {
    localStorage.setItem("financeflow.state.v1", "damaged");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("full", "QuotaExceededError"); });
    expect(() => resetDeviceData()).toThrow(/Couldn't save/);
    expect(localStorage.getItem("financeflow.state.v1")).toBe("damaged");
  });

  it("keeps both saves even when writes overlap before the first entry is stored", async () => {
    localStorage.setItem("financeflow.state.v1", JSON.stringify(initialFinanceState));
    vi.resetModules();
    const first = (await import("./store")).financeStore;
    first.getState();
    vi.resetModules();
    const second = (await import("./store")).financeStore;
    second.getState();
    const write = Storage.prototype.setItem;
    const input = { type: "expense" as const, amount: 10, categoryId: "cat-food", purseId: "purse-cash", date: "2026-12-03" };
    let overlapped = false;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
      if (!overlapped && key.startsWith("financeflow.journal.entry.")) {
        overlapped = true;
        second.addTransaction({ ...input, amount: 20 });
      }
      write.call(this, key, value);
    });
    first.addTransaction(input);
    expect(overlapped).toBe(true);
    vi.resetModules();
    const saved = (await import("./store")).financeStore.getState();
    expect(saved.transactions.map((transaction) => transaction.amount).sort()).toEqual([10, 20]);
    expect(new Set(saved.transactions.map((transaction) => transaction.recordNumber)).size).toBe(2);
  });

  it("reports denied storage without throwing during initial reads", async () => {
    vi.resetModules();
    const { financeStore } = await import("./store");
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => { throw new DOMException("denied", "SecurityError"); });
    expect(() => financeStore.getState()).not.toThrow();
    expect(financeStore.getDeviceStatus()).toBe("unavailable");
    expect(() => financeStore.setCurrency("EUR")).toThrow(/Couldn't save/);
  });
});