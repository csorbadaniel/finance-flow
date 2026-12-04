import { describe, expect, it } from "vitest";
import { initialFinanceState } from "./initialState";
import { applyFinanceCommand } from "./rules";

describe("pure finance rules", () => {
  it("rejects invalid references and leaves its input untouched", () => {
    const input = structuredClone(initialFinanceState);
    expect(() => applyFinanceCommand(input, { action: "add_record", record: {
      id: "new", recordNumber: "00001", type: "expense", amount: 10, categoryId: "missing", purseId: "purse-cash",
      date: "2026-12-03", createdAt: "2026-12-03T10:00:00Z",
    } })).toThrow(/unknown category/);
    expect(input).toEqual(initialFinanceState);
  });
});