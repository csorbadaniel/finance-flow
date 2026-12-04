import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DataTransfer } from "./DataTransfer";
import { financeStore } from "@/lib/finance/store";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
beforeEach(() => {
  localStorage.setItem("financeflow.state.v1", "damaged raw content");
  vi.stubGlobal("URL", { createObjectURL: vi.fn(() => "blob:recovery"), revokeObjectURL: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

describe("device recovery controls", () => {
  it("requires a recovery download and explicit confirmation before reset", async () => {
    const user = userEvent.setup();
    render(<DataTransfer />);
    expect(screen.getByRole("button", { name: "Reset device data" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Download recovery copy" }));
    expect(localStorage.getItem("financeflow.state.v1")).toBe("damaged raw content");
    await user.click(screen.getByRole("button", { name: "Reset device data" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(localStorage.getItem("financeflow.state.v1")).toBe("damaged raw content");
    await user.click(screen.getByRole("button", { name: "Reset device data" }));
    await user.click(screen.getByRole("button", { name: "Reset and keep recovery archive" }));
    expect(financeStore.getDeviceStatus()).toBe("ready");
    expect(financeStore.getState().transactions).toEqual([]);
  });
});