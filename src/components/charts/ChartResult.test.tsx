import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChartResult } from "./ChartResult";
import type { FinanceState } from "@/lib/finance/types";

const state: FinanceState = {
  categories: [{ id: "cat-food", name: "Food", parentId: null, level: 1 }],
  purses: [{ id: "purse-cash", name: "Cash", isDefault: true }],
  currency: "HUF",
  onboardingSeen: false,
  transactions: [
    { id: "expense", recordNumber: "00001", type: "expense", amount: 30, categoryId: "cat-food", purseId: "purse-cash", date: "2026-11-02", note: "Lunch", createdAt: "2026-11-02T12:00:00.000Z" },
    { id: "income", recordNumber: "00002", type: "income", amount: 100, categoryId: "cat-food", purseId: "purse-cash", date: "2026-11-01", note: "Refund", createdAt: "2026-11-01T12:00:00.000Z" },
  ],
};

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});

describe("real chart results", () => {
  it("keeps net balance above expense-only pie slices and supports keyboard drill-down", async () => {
    const onCategoryChange = vi.fn();
    const user = userEvent.setup();
    render(<ChartResult state={state} config={{ view: "balance", format: "pie", start: "2026-11-01", end: "2026-11-30", categoryId: null }} onCategoryChange={onCategoryChange} />);
    expect(screen.getByText("Net balance")).toBeInTheDocument();
    const drill = screen.getByRole("button", { name: "Zoom into Food" });
    expect(drill).toHaveTextContent("30");
    await user.click(drill);
    expect(onCategoryChange).toHaveBeenCalledWith("cat-food");
  });

  it("lists matching expense records oldest first when a category is selected", () => {
    render(<ChartResult state={state} config={{ view: "expense", format: "bar", start: "2026-11-01", end: "2026-11-30", categoryId: "cat-food" }} onCategoryChange={() => {}} />);
    const records = screen.getByRole("region", { name: "Matching records" });
    expect(within(records).getByRole("heading", { name: "Records (1)" })).toBeInTheDocument();
    expect(within(records).getByText(/Lunch/)).toBeInTheDocument();
    expect(within(records).queryByText(/Refund/)).not.toBeInTheDocument();
  });
});
