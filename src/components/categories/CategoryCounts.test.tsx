import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { CategoryTree } from "./CategoryTree";
import type { FinanceState } from "@/lib/finance/types";

describe("category subtree counts", () => {
  it("includes a descendant record in its parent count", () => {
    const state: FinanceState = {
      currency: "HUF", onboardingSeen: false,
      categories: [{ id: "parent", name: "Parent", parentId: null, level: 1 }, { id: "child", name: "Child", parentId: "parent", level: 2 }],
      purses: [{ id: "cash", name: "Cash", isDefault: true }],
      transactions: [{ id: "record", recordNumber: "00001", type: "expense", amount: 12, categoryId: "child", purseId: "cash", date: "2026-12-10", createdAt: "2026-12-10T00:00:00.000Z" }],
    };
    render(<CategoryTree state={state} onAddChild={() => {}} onEdit={() => {}} />);
    const parentRow = screen.getByText("Parent").parentElement;
    if (!parentRow) throw new Error("Parent row is required");
    expect(within(parentRow).getByText("1 records")).toBeInTheDocument();
  });
});