import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => ({
  signOut: vi.fn(),
  navigate: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  retryAuthSession: vi.fn(),
  auth: { isAuthenticated: true, isLoading: false, userEmail: "member@example.com", error: null as string | null },
}));
const { signOut, navigate, toastError, toastSuccess } = mocks;

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signOut: mocks.signOut } } }));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
  Link: ({ children, ...props }: { children: ReactNode }) => <a {...props}>{children}</a>,
}));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError, success: mocks.toastSuccess } }));
vi.mock("@/lib/auth/useAuth", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/lib/auth/sessionStore", () => ({ retryAuthSession: mocks.retryAuthSession }));

import { AccountSection } from "./AccountSection";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.isAuthenticated = true;
  mocks.auth.isLoading = false;
  mocks.auth.userEmail = "member@example.com";
  mocks.auth.error = null;
});

describe("account sign-out recovery", () => {
  it("offers a retry when the account session cannot be loaded", async () => {
    mocks.auth.isAuthenticated = false;
    mocks.auth.error = "Your account session could not be loaded.";
    const user = userEvent.setup();
    render(<AccountSection />);
    expect(screen.getByRole("alert")).toHaveTextContent("could not be loaded");
    await user.click(screen.getByRole("button", { name: "Retry account check" }));
    expect(mocks.retryAuthSession).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("link", { name: "Sign in" })).toBeInTheDocument();
  });

  it("announces account loading instead of rendering an empty region", () => {
    mocks.auth.isLoading = true;
    render(<AccountSection />);
    expect(screen.getByRole("status")).toHaveTextContent("Checking account…");
  });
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
