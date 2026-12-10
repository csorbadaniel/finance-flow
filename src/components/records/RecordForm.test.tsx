import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RecordForm } from "./RecordForm";
import { financeStore } from "@/lib/finance/store";
import { resetFinanceStore } from "@/test/resetFinanceStore";

describe("shared record form", () => {
  beforeEach(() => resetFinanceStore());

  it("submits comma decimal input with the selected record fields", async () => {
    const user = userEvent.setup();
    const state = financeStore.getState();
    const transaction = state.transactions[0];
    if (!transaction) throw new Error("Fixture record is required");
    const onSave = vi.fn();
    render(<RecordForm state={state} initialValues={transaction} onSave={onSave} submitLabel="Save changes" />);
    await user.clear(screen.getByLabelText("Amount (Ft)"));
    await user.type(screen.getByLabelText("Amount (Ft)"), "123,45");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSave).toHaveBeenCalledWith({ type: transaction.type, amount: 123.45, categoryId: transaction.categoryId, purseId: transaction.purseId, date: transaction.date, note: transaction.note ?? "" });
  });

  it("retains unsaved input after a rejected save and permits retry", async () => {
    const user = userEvent.setup();
    const state = financeStore.getState();
    const transaction = state.transactions[0];
    if (!transaction) throw new Error("Fixture record is required");
    const onSave = vi.fn().mockImplementationOnce(() => { throw new Error("Device is full"); });
    render(<RecordForm state={state} initialValues={transaction} onSave={onSave} submitLabel="Save changes" />);
    await user.clear(screen.getByLabelText("Amount (Ft)"));
    await user.type(screen.getByLabelText("Amount (Ft)"), "42");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByLabelText("Amount (Ft)")).toHaveValue("42");
    expect(screen.getByRole("alert")).toHaveTextContent("Device is full");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSave).toHaveBeenCalledTimes(2);
  });
});