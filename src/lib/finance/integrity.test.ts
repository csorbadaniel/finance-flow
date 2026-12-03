import { afterEach, describe, expect, it, vi } from "vitest";
import { exampleBackup, parseCsvBackup, parseJsonBackup, toCsv } from "./backup";
import { initialFinanceState } from "./initialState";
import { isInCurrentMonth } from "./selectors";

afterEach(() => vi.restoreAllMocks());

describe("finance integrity regressions", () => {
  it.each([
    { ...exampleBackup, currency: "INVALID" },
    { ...exampleBackup, version: 99 },
    { ...exampleBackup, transactions: [{ ...exampleBackup.transactions[0], date: "2026-02-30" }] },
    { ...exampleBackup, transactions: [{ ...exampleBackup.transactions[0], type: "invalid" }] },
    { ...exampleBackup, categories: [{ id: "cycle", name: "Cycle", parentId: "cycle", level: 1 }] },
  ])("rejects invalid imports rather than accepting damaged finance data", (data) => {
    expect(() => parseJsonBackup(JSON.stringify(data))).toThrow();
  });

  it("preserves every finance field in a CSV round-trip", () => {
    const data = {
      ...exampleBackup,
      currency: "EUR" as const,
      categories: exampleBackup.categories.map((category) => ({ ...category, icon: "🍕" })),
      transactions: exampleBackup.transactions.map((transaction) => ({ ...transaction, note: '  quoted "text",\r\nnext line  ' })),
    };
    expect(parseCsvBackup(toCsv(data))).toEqual(data);
  });

  it("rejects malformed CSV quoting", () => {
    expect(() => parseCsvBackup('kind,id,name\ncategory,c,"unterminated')).toThrow();
  });

  it("uses the record's calendar month even west of UTC", () => {
    const localDecember = new Date(2026, 11, 15);
    expect(isInCurrentMonth("2026-12-01", localDecember)).toBe(true);
    expect(isInCurrentMonth("2026-11-30", localDecember)).toBe(false);
  });

  it("preserves corrupt raw storage when a mutation is attempted", async () => {
    vi.resetModules();
    const raw = '{"transactions":broken';
    localStorage.setItem("financeflow.state.v1", raw);
    const { financeStore } = await import("./store");
    financeStore.getState();
    expect(() => financeStore.setCurrency("EUR")).toThrow(/recover|damaged/i);
    expect(localStorage.getItem("financeflow.state.v1")).toBe(raw);
  });

  it("rejects invalid mutation amounts, dates, and references without writing", async () => {
    vi.resetModules();
    const { financeStore } = await import("./store");
    const input = { type: "expense" as const, amount: 10, categoryId: "cat-food", purseId: "purse-cash", date: "2026-12-03" };
    expect(() => financeStore.addTransaction({ ...input, amount: Infinity })).toThrow();
    expect(() => financeStore.addTransaction({ ...input, date: "" })).toThrow();
    expect(() => financeStore.addTransaction({ ...input, categoryId: "missing" })).toThrow();
    expect(financeStore.getState().transactions).toEqual([]);
  });

  it("does not lose a record when two hydrated tabs save", async () => {
    localStorage.setItem("financeflow.state.v1", JSON.stringify(initialFinanceState));
    vi.resetModules();
    const first = (await import("./store")).financeStore;
    first.getState();
    vi.resetModules();
    const second = (await import("./store")).financeStore;
    second.getState();
    const input = { type: "expense" as const, amount: 10, categoryId: "cat-food", purseId: "purse-cash", date: "2026-12-03" };
    const a = first.addTransaction(input);
    const b = second.addTransaction({ ...input, amount: 20 });
    vi.resetModules();
    const loaded = (await import("./store")).financeStore.getState();
    expect(loaded.transactions.map((transaction) => transaction.id).sort()).toEqual([a.id, b.id].sort());
  });
});