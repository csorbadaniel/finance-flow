import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";

const signOut = vi.fn();
const navigate = vi.fn();
const toastError = vi.fn();
const toastSuccess = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signOut: (...args: unknown[]) => signOut(...args) } } }));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigate,
  Link: ({ children, ...props }: { children: ReactNode }) => <a {...props}>{children}</a>,
}));
vi.mock("sonner", () => ({ toast: { error: toastError, success: toastSuccess } }));
vi.mock("@/lib/auth/useAuth", () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, userEmail: "member@example.com", error: null }),
}));

import { AccountSection } from "./AccountSection";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("account sign-out recovery", () => {
  it("handles a rejected sign-out and keeps navigation in place", async () => {
    signOut.mockRejectedValue(new Error("offline"));
    const user = userEvent.setup();
    render(<AccountSection />);
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(toastError).toHaveBeenCalledWith("Could not sign out. Check your connection and try again.");
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeEnabled();
  });

  it("prevents duplicate sign-out requests while one is pending", async () => {
    let finish: ((value: { error: null }) => void) | undefined;
    signOut.mockImplementation(() => new Promise<{ error: null }>((resolve) => { finish = resolve; }));
    const user = userEvent.setup();
    render(<AccountSection />);
    const button = screen.getByRole("button", { name: "Sign out" });
    await user.click(button);
    expect(screen.getByRole("button", { name: "Signing out…" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Signing out…" }));
    expect(signOut).toHaveBeenCalledTimes(1);
    finish?.({ error: null });
    expect(await screen.findByRole("button", { name: "Sign out" })).toBeEnabled();
  });
});
